import { pool } from "@/server/bootstrap";
import { requireUser, requireWriter } from "@/server/auth";
import { ApiError, errorResponse, json, readJson, reqString, reqUuid } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const r = await pool.query(
      `SELECT f.id, f.label, f.target_phone, f.package_id, f.created_at,
              p.title AS package_title, p.operator_name AS operator, p.country_code AS country, p.category
       FROM favorite_targets f
       LEFT JOIN packages p ON p.id = f.package_id
       WHERE f.user_id = $1
       ORDER BY f.created_at DESC
       LIMIT 50`,
      [user.id]
    );
    return json({ favorites: r.rows });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireWriter(req);
    const body = await readJson(req);
    const label = reqString(body.label, "label", 60);
    const targetPhone = reqString(body.targetPhone, "targetPhone", 40);
    const packageId = body.packageId ? reqUuid(body.packageId, "packageId") : null;

    const r = await pool.query(
      `INSERT INTO favorite_targets (user_id, label, target_phone, package_id)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, target_phone) DO UPDATE SET label = EXCLUDED.label, package_id = COALESCE(EXCLUDED.package_id, favorite_targets.package_id)
       RETURNING id, label, target_phone, package_id, created_at`,
      [user.id, label, targetPhone, packageId]
    );
    return json({ favorite: r.rows[0] }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireWriter(req);
    const id = new URL(req.url).searchParams.get("id");
    if (!id) throw new ApiError(400, "INVALID_ID");
    await pool.query(`DELETE FROM favorite_targets WHERE id = $1 AND user_id = $2`, [reqUuid(id, "id"), user.id]);
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
