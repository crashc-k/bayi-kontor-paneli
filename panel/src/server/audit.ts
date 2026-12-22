import { pool } from "./bootstrap";
import type { AuthUser } from "./auth";

export async function logAudit(
  actor: AuthUser,
  action: string,
  targetType: string,
  targetId?: string | null,
  note?: string | null
): Promise<void> {
  try {
    await pool.query(
      `INSERT INTO admin_audit_logs (actor_user_id, actor_email, action, target_type, target_id, note)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [actor.id, actor.email, action, targetType, targetId ?? null, note ?? null]
    );
  } catch (err) {
    console.error("[audit] log yazılamadı:", err);
  }
}
