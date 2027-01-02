import { ensureReady, pool } from "@/server/bootstrap";
import { ApiError, errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Oturumsuz genel katalog: YALNIZ satış fiyatı ve temel bilgiler döner. Maliyet/provider_code ASLA dönmez.
export async function GET(req: Request) {
  try {
    await ensureReady();
    const sp = new URL(req.url).searchParams;
    const type = sp.get("type");
    const q = sp.get("q")?.trim() ?? "";

    const where = ["is_active = TRUE"];
    const params: unknown[] = [];

    if (type !== null && type !== "") {
      if (type !== "domestic" && type !== "international" && type !== "digital") {
        throw new ApiError(400, "INVALID_TYPE");
      }
      if (type === "digital") where.push(`category = 'EPIN'`);
      else if (type === "domestic") where.push(`country_code = 'TR' AND COALESCE(category, '') <> 'EPIN'`);
      else where.push(`country_code <> 'TR' AND COALESCE(category, '') <> 'EPIN'`);
    }

    if (q) {
      params.push(`%${q.slice(0, 80)}%`);
      where.push(`(title ILIKE $${params.length} OR operator_name ILIKE $${params.length} OR country_code ILIKE $${params.length})`);
    }

    const r = await pool.query(
      `SELECT id, country_code, operator_name, title, sale_price::text AS sale_price, category
       FROM packages
       WHERE ${where.join(" AND ")}
       ORDER BY (category = 'EPIN'), (country_code <> 'TR'), country_code, operator_name, sale_price
       LIMIT 200`,
      params
    );

    const packages = r.rows.map((p) => ({
      id: p.id as string,
      type: p.category === "EPIN" ? "digital" : p.country_code !== "TR" ? "international" : "domestic",
      countryCode: p.country_code as string,
      operator: p.operator_name as string,
      title: p.title as string,
      price: p.sale_price as string,
      category: (p.category as string | null) ?? null,
    }));

    const res = json({ packages });
    res.headers.set("Cache-Control", "public, max-age=60");
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
