import { pool } from "@/server/bootstrap";
import { requireUser } from "@/server/auth";
import { ApiError, errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// type: domestic = TR (EPIN hariç); international = TR dışı (EPIN hariç); digital = EPIN. Maliyet fiyatı dışarı verilmez.
export async function GET(req: Request) {
  try {
    await requireUser(req);
    const sp = new URL(req.url).searchParams;
    const type = sp.get("type");
    const country = sp.get("country");
    const operator = sp.get("operator");
    const where = ["is_active = TRUE"];
    const params: unknown[] = [];
    if (type !== null && type !== "") {
      if (type !== "domestic" && type !== "international" && type !== "digital") throw new ApiError(400, "INVALID_TYPE");
      if (type === "digital") where.push(`category = 'EPIN'`);
      else if (type === "domestic") where.push(`country_code = 'TR' AND COALESCE(category, '') <> 'EPIN'`);
      else where.push(`country_code <> 'TR' AND COALESCE(category, '') <> 'EPIN'`);
    }
    if (country) {
      if (!/^[A-Za-z]{2}$/.test(country)) throw new ApiError(400, "INVALID_COUNTRY");
      params.push(country.toUpperCase());
      where.push(`country_code = $${params.length}`);
    }
    if (operator) {
      if (operator.length > 60) throw new ApiError(400, "INVALID_OPERATOR");
      params.push(operator);
      where.push(`lower(operator_name) = lower($${params.length})`);
    }
    const r = await pool.query(
      `SELECT id, country_code, operator_name, title, sale_price::text AS sale_price, category,
              (country_code <> 'TR') AS international
       FROM packages WHERE ${where.join(" AND ")}
       ORDER BY (category = 'EPIN'), (country_code <> 'TR'), country_code, operator_name, sale_price`,
      params
    );
    const packages = r.rows.map((p) => ({
      id: p.id,
      type: p.category === "EPIN" ? "digital" : p.international ? "international" : "domestic",
      countryCode: p.country_code,
      operator: p.operator_name,
      title: p.title,
      price: p.sale_price,
      category: p.category ?? null, // VOICE | SMS | DATA | MIXED | TOPUP | EPIN | null
    }));
    return json({ packages });
  } catch (e) {
    return errorResponse(e);
  }
}
