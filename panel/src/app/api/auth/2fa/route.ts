import { pool } from "@/server/bootstrap";
import { requireUser } from "@/server/auth";
import { generateTotpSecret, matchTotpStep, otpauthUri } from "@/server/totp";
import { consumeTotp } from "@/server/totpUse";
import { clearAttempts, consumeAttempt } from "@/server/rateLimit";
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

    if (action !== "setup" && action !== "enable" && action !== "disable") {
      throw new ApiError(400, "INVALID_ACTION");
    }
    const code = typeof body.code === "string" ? body.code : "";
    const r = await pool.query(`SELECT totp_secret, totp_pending_secret, totp_enabled FROM users WHERE id = $1`, [user.id]);
    const secret = (r.rows[0]?.totp_secret ?? null) as string | null;
    const pending = (r.rows[0]?.totp_pending_secret ?? null) as string | null;
    const enabled = Boolean(r.rows[0]?.totp_enabled);
    const rKey = `2fa|${user.id}`;

    const invalid = (message: string) => new ApiError(400, "INVALID_TOTP_CODE", message);
    // Kod denemeleri girişteki gibi sınırlı: önce say, sonra doğrula, başarıda sıfırla.
    // Etkin anahtarın kodu tek kullanımlıktır.
    const requireCode = async (expected: string, message: string) => {
      await consumeAttempt(rKey);
      const used = await consumeTotp(user.id, expected, code);
      if (used !== "OK") throw invalid(used === "REUSED" ? "Bu kod kullanıldı, yeni kodu bekleyin" : message);
      await clearAttempts(rKey);
    };
    // Güncellemeler yalnız durum okunduğu gibi kaldıysa uygulanır (eşzamanlı istekler).
    const changed = (rowCount: number | null) => {
      if (!rowCount) throw new ApiError(409, "TOTP_STATE_CHANGED", "2FA durumu değişti, tekrar deneyin");
    };

    if (action === "setup") {
      // 2FA açıkken yeni anahtar yalnız geçerli mevcut kodla alınır. Eski anahtar, yenisi
      // doğrulanana kadar etkin kalır.
      if (enabled && secret) await requireCode(secret, "Yeni kurulum için mevcut 6 haneli kodu girin");
      const next = generateTotpSecret();
      const upd = await pool.query(
        `UPDATE users SET totp_pending_secret = $1
         WHERE id = $2 AND totp_enabled = $3 AND totp_secret IS NOT DISTINCT FROM $4`,
        [next, user.id, enabled, secret]
      );
      changed(upd.rowCount);
      return json({ secret: next, otpauthUrl: otpauthUri(user.email, next) });
    }

    if (action === "enable") {
      if (!pending) throw new ApiError(400, "TOTP_NOT_INITIALIZED", "Önce 2FA kurulumunu başlatın");
      await consumeAttempt(rKey);
      const step = matchTotpStep(pending, code);
      if (step === null) throw invalid("6 haneli doğrulama kodu geçersiz");
      await clearAttempts(rKey);
      // Yeni anahtarda adım, etkinleştirmede kullanılan koddan başlar (eski anahtarınki silinir).
      const upd = await pool.query(
        `UPDATE users SET totp_secret = totp_pending_secret, totp_pending_secret = NULL, totp_enabled = TRUE,
           totp_last_step = $3
         WHERE id = $1 AND totp_pending_secret = $2`,
        [user.id, pending, step]
      );
      changed(upd.rowCount);
      return json({ enabled: true });
    }

    if (enabled && secret) await requireCode(secret, "Kapatmak için geçerli 6 haneli kod girin");
    const upd = await pool.query(
      `UPDATE users SET totp_enabled = FALSE, totp_secret = NULL, totp_pending_secret = NULL, totp_last_step = NULL
       WHERE id = $1 AND totp_enabled = $2 AND totp_secret IS NOT DISTINCT FROM $3`,
      [user.id, enabled, secret]
    );
    changed(upd.rowCount);
    return json({ enabled: false });
  } catch (e) {
    return errorResponse(e);
  }
}
