import { getWalletStatement } from "@shared/features";
import { pool } from "@/server/bootstrap";
import { requireUser } from "@/server/auth";
import { ApiError, errorResponse, json, optInt } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(v: unknown): string {
  let s = v instanceof Date ? v.toISOString() : v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: Request) {
  try {
    const userId = (await requireUser(req)).id;
    const sp = new URL(req.url).searchParams;
    const format = sp.get("format");
    if (format && format !== "csv" && format !== "json") throw new ApiError(400, "INVALID_FORMAT");
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;

    const st = await getWalletStatement(userId, {
      from,
      to,
      limit: format === "csv" ? 1000 : optInt(sp, "limit"),
      offset: format === "csv" ? 0 : optInt(sp, "offset"),
    });
    // Servis note kolonunu seçmez; banka referansı için ayrı sorgu ile zenginleştirilir.
    const ids = st.entries.map((e: { id: string }) => e.id);
    const notes = new Map<string, string>();
    if (ids.length) {
      const n = await pool.query(`SELECT id, note FROM wallet_ledger WHERE id = ANY($1::uuid[]) AND note IS NOT NULL`, [ids]);
      for (const r of n.rows) notes.set(r.id, r.note);
    }
    const entries = st.entries.map((e: { id: string; [k: string]: unknown }) => ({ ...e, note: notes.get(e.id) ?? null }));

    if (format === "csv") {
      // Sunucuda dosya saklanmaz: basıldığı anda bellekte oluşturulup akış olarak indirilir.
      const cols = ["created_at", "entry_type", "amount", "balance_after", "note", "transaction_id"] as const;
      const csv =
        "\uFEFF" +
        [cols.join(","), ...entries.map((e: Record<string, unknown>) => cols.map((c) => csvCell(e[c])).join(","))].join("\r\n") +
        "\r\n";
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="cuzdan-ekstresi.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    return json({ entries, totals: st.totals, limit: st.limit, offset: st.offset });
  } catch (e) {
    return errorResponse(e);
  }
}
