import { isIP } from "node:net";
import { pool, ensureReady } from "@/server/bootstrap";
import { createSession, sessionCookieHeader, verifyPassword } from "@/server/auth";
import { consumeTotp } from "@/server/totpUse";
import { clearAttempts, consumeAttempt } from "@/server/rateLimit";
import { ApiError, errorResponse, json, readJson, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Hesap başına, IP'den bağımsız sınır. IP|e-posta sınırından (10) yüksektir.
const ACCOUNT_MAX_ATTEMPTS = 30;

// Vercel, x-forwarded-for başlığını istemcinin gönderdiğinin üzerine yazar. Vercel dışında bu başlık
// güvenilir değildir; orada asıl koruma hesap sınırıdır. IP olmayan değer anahtara girmez.
function rateKey(req: Request, email: string): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return `${isIP(fwd) ? fwd : "local"}|${email}`;
}

export async function POST(req: Request) {
  try {
    await ensureReady();
    const body = await readJson(req);
    const rawId = (
      typeof body.identifier === "string" ? body.identifier : typeof body.email === "string" ? body.email : ""
    )
      .trim()
      .toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const isDealerCode = /^\d{4,12}$/.test(rawId);

    if (!rawId || !password) {
      throw new ApiError(400, "EMPTY_EMAIL_OR_PASSWORD", "E-posta ve şifre alanları zorunludur");
    }
    if (!isDealerCode && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawId)) {
      throw new ApiError(400, "INVALID_EMAIL_FORMAT", "Geçerli bir e-posta adresi girin");
    }
    const keyId = reqString(rawId, "email", 200).toLowerCase();
    const rKey = rateKey(req, keyId);
    const accountKey = `acct|${keyId}`; // IP anahtarlarıyla çakışmaz: "acct" bir IP olamaz
    // Deneme, parola/kod kontrolünden önce sayılır; yalnız tam başarılı giriş sıfırlar.
    // Sıra önemli: IP sınırına takılan istek hesap sayacını artırmaz.
    await consumeAttempt(rKey);
    await consumeAttempt(accountKey, ACCOUNT_MAX_ATTEMPTS);

    if (password.length > 200) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta, bayi kodu veya şifre hatalı");
    }

    const r = await pool.query(
      `SELECT id, email, full_name, role, dealer_code, password_hash, must_change_password, is_active, totp_secret, totp_enabled
       FROM users WHERE ${isDealerCode ? "dealer_code = $1" : "lower(email) = $1"}`,
      [keyId]
    );
    const u = r.rows[0];
    // Hesap durumu/şifre yokluğu şifre doğrulanmadan önce sızdırılmaz (Audit #5).
    if (!u || !u.password_hash || !verifyPassword(password, u.password_hash as string)) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta, bayi kodu veya şifre hatalı");
    }
    if (u.is_active === false) {
      throw new ApiError(403, "ACCOUNT_DISABLED", "Bu hesap pasif durumdadır. Yöneticiyle iletişime geçin");
    }
    if (u.totp_enabled && u.totp_secret) {
      const totpCode = typeof body.totpCode === "string" ? body.totpCode.trim() : "";
      if (!totpCode) {
        throw new ApiError(401, "TOTP_REQUIRED", "2 adımlı doğrulama kodu gerekli");
      }
      const used = await consumeTotp(u.id as string, u.totp_secret as string, totpCode);
      if (used !== "OK") {
        throw new ApiError(
          401,
          "INVALID_TOTP_CODE",
          used === "REUSED" ? "Bu kod kullanıldı, yeni kodu bekleyin" : "6 haneli doğrulama kodu geçersiz"
        );
      }
    }

    await clearAttempts(rKey);
    await clearAttempts(accountKey);
    const rememberMe = typeof body.rememberMe === "boolean" ? body.rememberMe : undefined;
    const { token, maxAgeSeconds } = await createSession(u.id as string, { rememberMe });
    const res = json({
      user: {
        id: u.id,
        email: u.email,
        fullName: u.full_name,
        role: u.role,
        dealerCode: (u.dealer_code as string | null) ?? null,
        mustChangePassword: Boolean(u.must_change_password),
      },
    });
    res.headers.set("Set-Cookie", sessionCookieHeader(token, maxAgeSeconds));
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
