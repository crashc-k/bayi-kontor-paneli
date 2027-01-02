import crypto from "node:crypto";
import { isIP } from "node:net";
import { pool, ensureReady } from "@/server/bootstrap";
import { consumeAttempt } from "@/server/rateLimit";
import { ApiError, errorResponse, json, readJson, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESET_TTL_MS = 30 * 60 * 1000; // 30 dakika

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return isIP(fwd) ? fwd : "local";
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Self-servis şifre sıfırlama talebi.
// Hesabın var olup olmadığı ve ham token ASLA yanıtta dönmez.
export async function POST(req: Request) {
  try {
    await ensureReady();
    const body = await readJson(req);
    const rawId = (
      typeof body.identifier === "string" ? body.identifier : typeof body.email === "string" ? body.email : ""
    )
      .trim()
      .toLowerCase();
    const isDealerCode = /^\d{4,12}$/.test(rawId);

    if (!rawId) {
      throw new ApiError(400, "INVALID_EMAIL_FORMAT", "Geçerli bir e-posta adresi veya bayi kodu girin");
    }
    if (!isDealerCode && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawId)) {
      throw new ApiError(400, "INVALID_EMAIL_FORMAT", "Geçerli bir e-posta adresi veya bayi kodu girin");
    }
    const keyId = reqString(rawId, "email", 200).toLowerCase();
    await consumeAttempt(`fp|${clientIp(req)}`, 5);
    await consumeAttempt(`fp-acct|${keyId}`, 5);

    const resendKey = process.env.RESEND_API_KEY?.trim() || "";
    const mailFrom = process.env.MAIL_FROM?.trim() || "";
    const appUrl = (process.env.NEXT_PUBLIC_APP_URL?.trim() || "").replace(/\/$/, "");
    const hasEmailDelivery = Boolean(resendKey && mailFrom && appUrl);

    const r = await pool.query(
      `SELECT id, email, is_active FROM users WHERE ${isDealerCode ? "dealer_code = $1" : "lower(email) = $1"}`,
      [keyId]
    );
    const u = r.rows[0];
    if (u && u.is_active !== false) {
      const rawToken = crypto.randomBytes(32).toString("base64url");
      const tokenHash = hashToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TTL_MS).toISOString();
      await pool.query(
        `INSERT INTO password_reset_tokens (token_hash, user_id, delivery_mode, expires_at)
         VALUES ($1, $2, $3, $4::timestamptz)`,
        [tokenHash, u.id, hasEmailDelivery ? "EMAIL" : "ADMIN_QUEUE", expiresAt]
      );

      if (hasEmailDelivery) {
        const resetUrl = `${appUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
        try {
          const mailRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: mailFrom,
              to: [u.email as string],
              subject: "Bayi Kontör Paneli - Şifre Sıfırlama",
              text: `Şifrenizi yenilemek için aşağıdaki bağlantıya 30 dakika içinde tıklayın:\n\n${resetUrl}\n\nBu talebi siz yapmadıysanız dikkate almayın.`,
            }),
          });
          if (!mailRes.ok) {
            console.error("[forgot-password] Resend hata yanıtı:", mailRes.status);
          }
        } catch (mailErr) {
          console.error("[forgot-password] e-posta gönderilemedi:", mailErr);
        }
      }
    }

    return json({ ok: true, mode: hasEmailDelivery ? "email" : "admin" });
  } catch (e) {
    return errorResponse(e);
  }
}
