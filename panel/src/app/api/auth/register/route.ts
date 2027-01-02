import { isIP } from "node:net";
import { pool, ensureReady } from "@/server/bootstrap";
import { createSession, hashPassword, nextDealerCode, sessionCookieHeader } from "@/server/auth";
import { consumeAttempt } from "@/server/rateLimit";
import { ApiError, errorResponse, json, readJson, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const REGISTER_MAX_PER_IP = 10;

function registerRateKey(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return `reg|${isIP(fwd) ? fwd : "local"}`;
}

// Herkese açık kayıt: Daima salt okunur 'VIEWER' (İzleyici / Demo) rolü ve 0.00 TRY cüzdan oluşturur.
// Gövdeden gelen herhangi bir role veya bakiye alanı YOK SAYILIR.
export async function POST(req: Request) {
  try {
    await ensureReady();
    await consumeAttempt(registerRateKey(req), REGISTER_MAX_PER_IP);

    const body = await readJson(req);
    const fullName = reqString(body.fullName, "fullName", 120);
    const emailRaw = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : password;

    if (!emailRaw || !password) {
      throw new ApiError(400, "EMPTY_EMAIL_OR_PASSWORD", "E-posta ve şifre alanları zorunludur");
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      throw new ApiError(400, "INVALID_EMAIL_FORMAT", "Geçerli bir e-posta adresi girin");
    }
    if (password.length < 8) {
      throw new ApiError(400, "PASSWORD_TOO_SHORT", "Şifre en az 8 karakter olmalıdır");
    }
    if (password.length > 200) {
      throw new ApiError(400, "INVALID_PASSWORD", "Şifre en fazla 200 karakter olabilir");
    }
    if (password !== confirmPassword) {
      throw new ApiError(400, "PASSWORDS_MISMATCH", "Şifreler birbiriyle eşleşmiyor");
    }

    const email = reqString(emailRaw, "email", 200).toLowerCase();
    let userRow: { id: string; email: string; full_name: string; role: string; dealer_code: string } | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const dealerCode = await nextDealerCode(client);
        const u = await client.query(
          `INSERT INTO users (email, full_name, role, dealer_code, password_hash, must_change_password, is_active, password_changed_at)
           VALUES ($1, $2, 'VIEWER', $3, $4, FALSE, TRUE, NOW())
           RETURNING id, email, full_name, role, dealer_code`,
          [email, fullName, dealerCode, hashPassword(password)]
        );
        userRow = u.rows[0] as { id: string; email: string; full_name: string; role: string; dealer_code: string };
        // Cüzdan 0.00 TRY ile açılır; hiçbir kredi/demo bakiye eklenmez.
        await client.query(
          `INSERT INTO wallets (user_id, currency, balance) VALUES ($1, 'TRY', 0.00)`,
          [userRow.id]
        );
        await client.query("COMMIT");
        break;
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        const pgErr = err as { code?: string; constraint?: string };
        if (pgErr.code === "23505" && pgErr.constraint === "users_dealer_code_uq" && attempt < 2) {
          continue;
        }
        if (pgErr.code === "23505") {
          throw new ApiError(409, "EMAIL_ALREADY_EXISTS", "Bu e-posta adresiyle zaten bir hesap var");
        }
        throw err;
      } finally {
        client.release();
      }
    }
    if (!userRow) throw new ApiError(500, "INTERNAL_ERROR", "Bayi kodu üretilemedi, tekrar deneyin");

    const { token, maxAgeSeconds } = await createSession(userRow.id);
    const res = json(
      {
        user: {
          id: userRow.id,
          email: userRow.email,
          fullName: userRow.full_name,
          role: userRow.role,
          dealerCode: userRow.dealer_code,
          mustChangePassword: false,
        },
      },
      201
    );
    res.headers.set("Set-Cookie", sessionCookieHeader(token, maxAgeSeconds));
    return res;
  } catch (e) {
    return errorResponse(e);
  }
}
