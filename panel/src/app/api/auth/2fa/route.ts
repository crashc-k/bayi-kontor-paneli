import { pool } from "@/server/bootstrap";
import { requireUser } from "@/server/auth";
import { generateTotpSecret, otpauthUri, verifyTotp } from "@/server/totp";
import { ApiError, errorResponse, json, readJson } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET: mevcut 2FA durumunu döndürür.
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const r = await pool.query(`SELECT totp_enabled FROM users WHERE id = $1`, [user.id]);
    return json({ enabled: Boolean(r.rows[0]?.totp_enabled) });
  } catch (e) {
    return errorResponse(e);
  }
}

// POST { action: 'setup' | 'enable' | 'disable', code?: string }
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const body = await readJson(req);
    const action = body.action;

    if (action === "setup") {
      const secret = generateTotpSecret();
      await pool.query(`UPDATE users SET totp_secret = $1, totp_enabled = FALSE WHERE id = $2`, [secret, user.id]);
      return json({ secret, otpauthUrl: otpauthUri(user.email, secret) });
    }

    if (action === "enable") {
      const code = typeof body.code === "string" ? body.code : "";
      const r = await pool.query(`SELECT totp_secret FROM users WHERE id = $1`, [user.id]);
      const secret = r.rows[0]?.totp_secret as string | null;
      if (!secret) throw new ApiError(400, "TOTP_NOT_INITIALIZED", "Önce 2FA kurulumunu başlatın");
      if (!verifyTotp(secret, code)) throw new ApiError(400, "INVALID_TOTP_CODE", "6 haneli doğrulama kodu geçersiz");
      await pool.query(`UPDATE users SET totp_enabled = TRUE WHERE id = $1`, [user.id]);
      return json({ enabled: true });
    }

    if (action === "disable") {
      const code = typeof body.code === "string" ? body.code : "";
      const r = await pool.query(`SELECT totp_secret, totp_enabled FROM users WHERE id = $1`, [user.id]);
      if (r.rows[0]?.totp_enabled && r.rows[0]?.totp_secret) {
        if (!verifyTotp(r.rows[0].totp_secret as string, code)) {
          throw new ApiError(400, "INVALID_TOTP_CODE", "Kapatmak için geçerli 6 haneli kod girin");
        }
      }
      await pool.query(`UPDATE users SET totp_enabled = FALSE, totp_secret = NULL WHERE id = $1`, [user.id]);
      return json({ enabled: false });
    }

    throw new ApiError(400, "INVALID_ACTION");
  } catch (e) {
    return errorResponse(e);
  }
}
