import { ensureReady, pool } from "@/server/bootstrap";
import { errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Oturumsuz genel istatistik: yalnız aktif paket/operatör/ülke sayıları. Maliyet veya kullanıcı verisi ASLA dönmez.
export async function GET() {
  try {
    await ensureReady();
    const r = await pool.query(`
      SELECT
        COUNT(*)::int AS active_packages,
        COUNT(DISTINCT lower(operator_name))::int AS operator_count,
        COUNT(DISTINCT country_code) FILTER (WHERE country_code <> 'DG')::int AS country_count,
        COUNT(DISTINCT lower(operator_name)) FILTER (WHERE category = 'EPIN')::int AS digital_brand_count
      FROM packages
      WHERE is_active = TRUE
    `);
    const row = r.rows[0] ?? {};
    const res = json({
      activePackages: Number(row.active_packages ?? 0),
      operatorCount: Number(row.operator_count ?? 0),
      countryCount: Number(row.country_count ?? 0),
      digitalBrandCount: Number(row.digital_brand_count ?? 0),
    });
    res.headers.set("Cache-Control", "public, max-age=60");
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
