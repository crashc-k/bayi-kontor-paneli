import crypto from "node:crypto";
import { isIP } from "node:net";
import { pool, ensureReady } from "@/server/bootstrap";
import { hashPassword } from "@/server/auth";
import { consumeAttempt } from "@/server/rateLimit";
import { ApiError, errorResponse, json, readJson } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return isIP(fwd) ? fwd : "local";
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Token ile şifre yenileme (tek kullanımlık, tüm eski oturumları kapatır).
export async function POST(req: Request) {
  try {
    await ensureReady();
    await consumeAttempt(`rp|${clientIp(req)}`, 10);

    const body = await readJson(req);
    const token = typeof body.token === "string" ? body.token.trim() : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : newPassword;

    if (token.length < 20) {
      throw new ApiError(400, "INVALID_RESET_TOKEN", "Şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş");
    }
    if (newPassword.length < 8 || newPassword.length > 200) {
      throw new ApiError(400, "PASSWORD_TOO_SHORT", "Yeni şifre en az 8 karakter olmalıdır");
    }
    if (newPassword !== confirmPassword) {
      throw new ApiError(400, "PASSWORDS_MISMATCH", "Yeni şifreler birbiriyle eşleşmiyor");
    }

    const tokenHash = hashToken(token);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const tok = await client.query(
        `UPDATE password_reset_tokens
         SET used_at = NOW()
         WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
         RETURNING user_id`,
        [tokenHash]
      );
      if (tok.rowCount === 0) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw new ApiError(400, "INVALID_RESET_TOKEN", "Şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş");
      }
      const userId = tok.rows[0].user_id as string;
      await client.query(
        `UPDATE users
         SET password_hash = $1, must_change_password = FALSE, password_changed_at = NOW()
         WHERE id = $2`,
        [hashPassword(newPassword), userId]
      );
      await client.query(`DELETE FROM user_sessions WHERE user_id = $1`, [userId]);
      await client.query(
        `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
        [userId]
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
