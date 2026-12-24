import { pool } from "@/server/bootstrap";
import { requireAdmin } from "@/server/auth";
import { logAudit } from "@/server/audit";
import { ApiError, errorResponse, json, readJson } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_RATES: [string, number, number][] = [
  ["USD", 36.5, 10],
  ["EUR", 39.2, 10],
  ["AZN", 21.5, 10],
  ["SAR", 9.75, 10],
];

async function ensureDefaultRates() {
  for (const [cur, rate, markup] of DEFAULT_RATES) {
    await pool.query(
      `INSERT INTO exchange_rates (currency, try_rate, markup_pct) VALUES ($1, $2, $3) ON CONFLICT (currency) DO NOTHING`,
      [cur, rate, markup]
    );
  }
}

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    await ensureDefaultRates();
    const r = await pool.query(
      `SELECT currency, try_rate::text AS try_rate, markup_pct::text AS markup_pct, updated_at
       FROM exchange_rates ORDER BY currency ASC`
    );
    return json({ rates: r.rows });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST { currency, tryRate, markupPct, reprice?: boolean }
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    await ensureDefaultRates();
    const body = await readJson(req);
    const currency = typeof body.currency === "string" ? body.currency.trim().toUpperCase() : "";
    if (!/^[A-Z]{3}$/.test(currency)) throw new ApiError(400, "INVALID_CURRENCY");
    const tryRate = Number(body.tryRate);
    const markupPct = Number(body.markupPct ?? 8);
    if (!Number.isFinite(tryRate) || tryRate <= 0 || tryRate > 10_000) throw new ApiError(400, "INVALID_RATE");
    if (!Number.isFinite(markupPct) || markupPct < 0 || markupPct > 200) throw new ApiError(400, "INVALID_MARKUP");

    await pool.query(
      `INSERT INTO exchange_rates (currency, try_rate, markup_pct, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (currency) DO UPDATE SET try_rate = EXCLUDED.try_rate, markup_pct = EXCLUDED.markup_pct, updated_at = NOW()`,
      [currency, tryRate.toFixed(4), markupPct.toFixed(2)]
    );

    let updatedPackages = 0;
    if (body.reprice) {
      const upd = await pool.query(
        `UPDATE packages
         SET cost_price = ROUND((source_cost * $1::numeric)::numeric, 2),
             sale_price = ROUND((source_cost * $1::numeric * (1 + $2::numeric / 100))::numeric, 2)
         WHERE source_currency = $3 AND source_cost IS NOT NULL`,
        [tryRate.toFixed(4), markupPct.toFixed(2), currency]
      );
      updatedPackages = upd.rowCount ?? 0;
    }

    // Kaynak döviz maliyeti girilmemiş paket fiyatlandırılamaz; bunu başarı gibi göstermeyiz.
    const notice =
      body.reprice && updatedPackages === 0
        ? `Kur kaydedildi ama hiçbir paket güncellenmedi: ${currency} kaynak maliyeti girilmiş paket yok.`
        : null;

    await logAudit(
      admin,
      "FX_RATE_UPDATE",
      "exchange_rates",
      currency,
      `1 ${currency} = ${tryRate.toFixed(4)} TRY, marj %${markupPct.toFixed(2)}, güncellenen paket: ${updatedPackages}`
    );

    return json({ ok: true, currency, updatedPackages, notice });
  } catch (e) {
    return errorResponse(e);
  }
}
