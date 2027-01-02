import { pool } from "@/server/bootstrap";
import { requireAdmin } from "@/server/auth";
import { logAudit } from "@/server/audit";
import { ApiError, errorResponse, json, readJson, reqUuid } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_STATUS = new Set(["NEW", "CONTACTED", "APPROVED", "REJECTED"]);

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const r = await pool.query(
      `SELECT id, full_name, company_name, phone, email, city, message, status, admin_note, created_at, updated_at
       FROM dealer_applications
       ORDER BY created_at DESC
       LIMIT 100`
    );
    return json({ applications: r.rows });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await readJson(req);
    const id = reqUuid(body.id, "id");
    const status = typeof body.status === "string" ? body.status.toUpperCase() : "";
    if (!ALLOWED_STATUS.has(status)) {
      throw new ApiError(400, "INVALID_ACTION", "Geçersiz başvuru durumu");
    }
    const adminNote =
      typeof body.adminNote === "string" ? body.adminNote.trim().slice(0, 500) || null : null;

    const r = await pool.query(
      `UPDATE dealer_applications
       SET status = $1, admin_note = COALESCE($2, admin_note), updated_at = NOW()
       WHERE id = $3
       RETURNING id, full_name, email, status, admin_note, updated_at`,
      [status, adminNote, id]
    );
    if (r.rowCount === 0) {
      throw new ApiError(404, "TRANSACTION_NOT_FOUND", "Başvuru bulunamadı");
    }
    await logAudit(admin, "DEALER_APPLICATION_UPDATE", "dealer_applications", id, `${r.rows[0].email} -> ${status}`);
    return json({ application: r.rows[0] });
  } catch (e) {
    return errorResponse(e);
  }
}
