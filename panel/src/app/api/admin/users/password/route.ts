import { pool } from "@/server/bootstrap";
import { hashPassword, requireAdmin } from "@/server/auth";
import { logAudit } from "@/server/audit";
import { ApiError, errorResponse, json, readJson, reqUuid } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Yönetici: herhangi bir bayinin/kullanıcının şifresini belirler, sıfırlar veya hesabını aktif/pasif yapar.
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await readJson(req);
    const userId = reqUuid(body.userId, "userId");

    const exists = await pool.query(`SELECT id, email, role FROM users WHERE id = $1`, [userId]);
    if (exists.rowCount === 0) throw new ApiError(404, "USER_NOT_FOUND", "Kullanıcı bulunamadı");
    const target = exists.rows[0];

    if (typeof body.isActive === "boolean") {
      if (target.id === admin.id && !body.isActive) {
        throw new ApiError(400, "CANNOT_DISABLE_SELF", "Kendi yönetici hesabınızı pasife alamazsınız");
      }
      await pool.query(`UPDATE users SET is_active = $1 WHERE id = $2`, [body.isActive, userId]);
      if (!body.isActive) {
        await pool.query(`DELETE FROM user_sessions WHERE user_id = $1`, [userId]);
      }
      await logAudit(admin, body.isActive ? "USER_ENABLE" : "USER_DISABLE", "users", userId, target.email as string);
      if (body.password === undefined) return json({ ok: true, isActive: body.isActive });
    }

    if (target.id === admin.id) {
      throw new ApiError(
        400,
        "USE_SELF_PASSWORD_CHANGE",
        "Kendi şifrenizi Ayarlar → Şifre Değiştir ekranından mevcut şifre ve 2FA ile güncelleyin"
      );
    }

    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 8 || password.length > 200) {
      throw new ApiError(400, "PASSWORD_TOO_SHORT", "Şifre en az 8 karakter olmalıdır");
    }
    const mustChange = body.mustChangePassword === undefined ? true : Boolean(body.mustChangePassword);

    await pool.query(
      `UPDATE users
       SET password_hash = $1, must_change_password = $2, password_changed_at = NOW()
       WHERE id = $3`,
      [hashPassword(password), mustChange, userId]
    );
    // Eski oturumları ve bekleyen sıfırlama taleplerini kapat
    await pool.query(`DELETE FROM user_sessions WHERE user_id = $1`, [userId]);
    await pool.query(
      `UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL`,
      [userId]
    );
    await logAudit(
      admin,
      "USER_PASSWORD_RESET",
      "users",
      userId,
      `${target.email} (ilk girişte değişim: ${mustChange ? "evet" : "hayır"})`
    );

    return json({ ok: true, mustChangePassword: mustChange });
  } catch (e) {
    return errorResponse(e);
  }
}
