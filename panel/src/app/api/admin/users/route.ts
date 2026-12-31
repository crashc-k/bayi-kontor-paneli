import { pool } from "@/server/bootstrap";
import { hashPassword, requireAdmin } from "@/server/auth";
import { logAudit } from "@/server/audit";
import { ApiError, errorResponse, json, readJson, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Yönetici: kullanıcı (bayi/admin) listesi (password_hash dışarı verilmez, yalnız durum bilgisi döner)
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const r = await pool.query(
      `SELECT u.id, u.email, u.full_name, u.role, u.created_at,
              (u.password_hash IS NOT NULL) AS has_password,
              COALESCE(u.must_change_password, FALSE) AS must_change_password,
              COALESCE(u.is_active, TRUE) AS is_active,
              u.password_changed_at,
              COALESCE(w.balance, 0)::text AS balance, COALESCE(w.currency, 'TRY') AS currency
       FROM users u
       LEFT JOIN wallets w ON w.user_id = u.id
       ORDER BY u.created_at DESC`
    );
    return json({ users: r.rows });
  } catch (e) {
    return errorResponse(e);
  }
}

// Yönetici: yeni bayi veya yönetici hesabı oluşturur (cüzdanı 0.00 TRY ile açar).
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await readJson(req);
    const email = reqString(body.email, "email", 200).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, "INVALID_EMAIL_FORMAT");
    const fullName = reqString(body.fullName, "fullName", 120);
    const password = reqString(body.password, "password", 200);
    if (password.length < 8) throw new ApiError(400, "PASSWORD_TOO_SHORT", "Şifre en az 8 karakter olmalı");
    const role = body.role === "ADMIN" ? "ADMIN" : "DEALER";
    const mustChange = body.mustChangePassword === undefined ? true : Boolean(body.mustChangePassword);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const u = await client.query(
        `INSERT INTO users (email, full_name, role, password_hash, must_change_password, is_active, password_changed_at)
         VALUES ($1, $2, $3, $4, $5, TRUE, NOW())
         RETURNING id, email, full_name, role, created_at, must_change_password, is_active`,
        [email, fullName, role, hashPassword(password), mustChange]
      );
      const userId = u.rows[0].id as string;
      await client.query(
        `INSERT INTO wallets (user_id, currency, balance) VALUES ($1, 'TRY', 0.00)`,
        [userId]
      );
      await client.query("COMMIT");
      await logAudit(admin, "USER_CREATE", "users", userId, `${email} (${role})`);
      return json({ user: u.rows[0] }, 201);
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      if ((err as { code?: string }).code === "23505") throw new ApiError(409, "EMAIL_ALREADY_EXISTS");
      throw err;
    } finally {
      client.release();
    }
  } catch (e) {
    return errorResponse(e);
  }
}
