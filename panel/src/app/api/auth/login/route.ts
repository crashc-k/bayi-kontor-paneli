import { pool, ensureReady } from "@/server/bootstrap";
import { createSession, sessionCookieHeader, verifyPassword } from "@/server/auth";
import { ApiError, errorResponse, json, readJson, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Basit bellek içi deneme sınırı: aynı IP+eposta 15 dk içinde en çok 10 başarısız deneme.
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;
const attempts = new Map<string, { count: number; resetAt: number }>();

function rateKey(req: Request, email: string): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  return `${fwd}|${email}`;
}

function checkRateLimit(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (entry && entry.resetAt > now && entry.count >= MAX_ATTEMPTS) {
    throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Çok fazla hatalı giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.");
  }
  if (entry && entry.resetAt <= now) attempts.delete(key);
}

function recordFailure(key: string) {
  const now = Date.now();
  const entry = attempts.get(key);
  if (!entry || entry.resetAt <= now) {
    attempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export async function POST(req: Request) {
  try {
    await ensureReady();
    const body = await readJson(req);
    const email = reqString(body.email, "email", 200).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    const rKey = rateKey(req, email);
    checkRateLimit(rKey);

    if (!password || password.length > 200) {
      recordFailure(rKey);
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }

    const r = await pool.query(
      `SELECT id, email, full_name, role, password_hash FROM users WHERE lower(email) = $1`,
      [email]
    );
    if (r.rowCount === 0) {
      recordFailure(rKey);
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }
    const u = r.rows[0];
    if (!verifyPassword(password, u.password_hash as string | null)) {
      recordFailure(rKey);
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }

    attempts.delete(rKey);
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
