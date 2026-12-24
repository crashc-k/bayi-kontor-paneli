import { pool, ensureReady } from "@/server/bootstrap";
import { createSession, sessionCookieHeader, verifyPassword } from "@/server/auth";
import { verifyTotp } from "@/server/totp";
import { clearAttempts, consumeAttempt } from "@/server/rateLimit";
import { ApiError, errorResponse, json, readJson, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function rateKey(req: Request, email: string): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return `${fwd}|${email}`;
}

export async function POST(req: Request) {
  try {
    await ensureReady();
    const body = await readJson(req);
    const email = reqString(body.email, "email", 200).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const rKey = rateKey(req, email);
    // Deneme, parola/kod kontrolünden önce sayılır; yalnız tam başarılı giriş sıfırlar.
    await consumeAttempt(rKey);

    if (!password || password.length > 200) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }

    const r = await pool.query(
      `SELECT id, email, full_name, role, password_hash, totp_secret, totp_enabled FROM users WHERE lower(email) = $1`,
      [email]
    );
    if (r.rowCount === 0) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }
    const u = r.rows[0];
    if (!verifyPassword(password, u.password_hash as string | null)) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }
    if (u.totp_enabled && u.totp_secret) {
      const totpCode = typeof body.totpCode === "string" ? body.totpCode.trim() : "";
      if (!totpCode) {
        throw new ApiError(401, "TOTP_REQUIRED", "2 adımlı doğrulama kodu gerekli");
      }
      if (!verifyTotp(u.totp_secret as string, totpCode)) {
        throw new ApiError(401, "INVALID_TOTP_CODE", "6 haneli doğrulama kodu geçersiz");
      }
    }

    await clearAttempts(rKey);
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
