import { pool } from "@/server/bootstrap";
import { requireAdmin } from "@/server/auth";
import { errorResponse, json, optInt } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const sp = new URL(req.url).searchParams;
    const limit = Math.min(optInt(sp, "limit") ?? 50, 200);
    const r = await pool.query(
      `SELECT id, actor_email, action, target_type, target_id, note, created_at
       FROM admin_audit_logs
       ORDER BY created_at DESC
       LIMIT $1`,
      [limit]
    );
    return json({ logs: r.rows });
  } catch (e) {
    return errorResponse(e);
  }
}
