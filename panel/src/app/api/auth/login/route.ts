import { pool, ensureReady } from "@/server/bootstrap";
import { createSession, sessionCookieHeader, verifyPassword } from "@/server/auth";
import { verifyTotp } from "@/server/totp";
import { ApiError, errorResponse, json, readJson, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Kalıcı (PostgreSQL) giriş deneme sınırı: aynı IP+eposta 15 dk içinde en çok 10 hatalı deneme.
// Sunucu yeniden başlasa ya da serverless örnek değişse bile sıfırlanmaz.
const WINDOW_MINUTES = 15;
const MAX_ATTEMPTS = 10;

function rateKey(req: Request, email: string): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return `${fwd}|${email}`;
}

async function checkRateLimit(key: string) {
  const r = await pool.query(
    `SELECT count, reset_at FROM login_attempts WHERE key = $1 AND reset_at > NOW()`,
    [key]
  );
  if (r.rowCount && r.rowCount > 0 && Number(r.rows[0].count) >= MAX_ATTEMPTS) {
    throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Çok fazla hatalı giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.");
  }
}

async function recordFailure(key: string) {
  await pool.query(
    `INSERT INTO login_attempts (key, count, reset_at)
     VALUES ($1, 1, NOW() + INTERVAL '${WINDOW_MINUTES} minutes')
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN login_attempts.reset_at <= NOW() THEN 1 ELSE login_attempts.count + 1 END,
       reset_at = CASE WHEN login_attempts.reset_at <= NOW() THEN NOW() + INTERVAL '${WINDOW_MINUTES} minutes' ELSE login_attempts.reset_at END`,
    [key]
  );
}

async function clearFailures(key: string) {
  await pool.query(`DELETE FROM login_attempts WHERE key = $1`, [key]);
}

export async function POST(req: Request) {
  try {
    await ensureReady();
    const body = await readJson(req);
    const email = reqString(body.email, "email", 200).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const rKey = rateKey(req, email);
    await checkRateLimit(rKey);

    if (!password || password.length > 200) {
      await recordFailure(rKey);
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }

    const r = await pool.query(
      `SELECT id, email, full_name, role, password_hash, totp_secret, totp_enabled FROM users WHERE lower(email) = $1`,
      [email]
    );
    if (r.rowCount === 0) {
      await recordFailure(rKey);
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }
    const u = r.rows[0];
    if (!verifyPassword(password, u.password_hash as string | null)) {
      await recordFailure(rKey);
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }
    if (u.totp_enabled && u.totp_secret) {
      const totpCode = typeof body.totpCode === "string" ? body.totpCode.trim() : "";
      if (!totpCode) {
        throw new ApiError(401, "TOTP_REQUIRED", "2 adımlı doğrulama kodu gerekli");
      }
      if (!verifyTotp(u.totp_secret as string, totpCode)) {
        await recordFailure(rKey);
        throw new ApiError(401, "INVALID_TOTP_CODE", "6 haneli doğrulama kodu geçersiz");
      }
    }

    await clearFailures(rKey);
    const { token, maxAgeSeconds } = await createSession(u.id as string);
    const res = json({
      user: { id: u.id, email: u.email, fullName: u.full_name, role: u.role },
    });
    res.headers.set("Set-Cookie", sessionCookieHeader(token, maxAgeSeconds));
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
