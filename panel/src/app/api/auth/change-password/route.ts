import { pool } from "@/server/bootstrap";
import { getSessionTokenHash, hashPassword, requireUser, verifyPassword } from "@/server/auth";
import { logAudit } from "@/server/audit";
import { clearAttempts, consumeAttempt } from "@/server/rateLimit";
import { consumeTotp } from "@/server/totpUse";
import { ApiError, errorResponse, json, readJson } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Oturum açmış kullanıcının kendi şifresini değiştirmesi (deneme sınırı + 2FA + denetim kaydı).
export async function POST(req: Request) {
  try {
    const user = await requireUser(req, { allowMustChange: true });
    const rlKey = `pwd|${user.id}`;
    await consumeAttempt(rlKey, 10);

    const body = await readJson(req);
    const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
    const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : newPassword;

    if (!currentPassword || !newPassword) {
      throw new ApiError(400, "EMPTY_EMAIL_OR_PASSWORD", "Mevcut ve yeni şifre alanları zorunludur");
    }
    if (newPassword.length < 8 || newPassword.length > 200) {
      throw new ApiError(400, "PASSWORD_TOO_SHORT", "Yeni şifre en az 8 karakter olmalıdır");
    }
    if (newPassword !== confirmPassword) {
      throw new ApiError(400, "PASSWORDS_MISMATCH", "Yeni şifreler birbiriyle eşleşmiyor");
    }
    if (currentPassword === newPassword) {
      throw new ApiError(400, "PASSWORD_SAME_AS_CURRENT", "Yeni şifre mevcut şifreyle aynı olamaz");
    }

    const r = await pool.query(`SELECT password_hash, totp_secret, totp_enabled FROM users WHERE id = $1`, [user.id]);
    const u = r.rows[0];
    const stored = u?.password_hash as string | null | undefined;
    if (!verifyPassword(currentPassword, stored)) {
      throw new ApiError(401, "CURRENT_PASSWORD_WRONG", "Mevcut şifreniz hatalı");
    }
    if (u?.totp_enabled && u?.totp_secret) {
      const totpCode = typeof body.totpCode === "string" ? body.totpCode.trim() : "";
      if (!totpCode) {
        throw new ApiError(401, "TOTP_REQUIRED", "2 adımlı doğrulama kodu gerekli");
      }
      const used = await consumeTotp(user.id, u.totp_secret as string, totpCode);
      if (used !== "OK") {
        throw new ApiError(
          401,
          "INVALID_TOTP_CODE",
          used === "REUSED" ? "Bu kod kullanıldı, yeni kodu bekleyin" : "6 haneli doğrulama kodu geçersiz"
        );
      }
    }

    await pool.query(
      `UPDATE users
       SET password_hash = $1, must_change_password = FALSE, password_changed_at = NOW()
       WHERE id = $2`,
      [hashPassword(newPassword), user.id]
    );

    // Güvenlik: Bu kullanıcının diğer açık oturumlarını ve bekleyen sıfırlama taleplerini kapat (mevcut oturum açık kalır).
    const currentHash = getSessionTokenHash(req);
    if (currentHash) {
      await pool.query(`DELETE FROM user_sessions WHERE user_id = $1 AND token_hash <> $2`, [user.id, currentHash]);
    }
    await pool.query(
      `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
      [user.id]
    );
    await clearAttempts(rlKey);
    await logAudit(user, "SELF_PASSWORD_CHANGE", "users", user.id, user.email);

    return json({ ok: true, mustChangePassword: false });
  } catch (e) {
    return errorResponse(e);
  }
}
