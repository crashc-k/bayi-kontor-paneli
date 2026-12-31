import crypto from "node:crypto";
import { ensureReady, pool } from "./bootstrap";
import { ApiError } from "./http";

export const SESSION_COOKIE = "bk_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 gün
const SCRYPT_KEYLEN = 64;

export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  role: string;
  mustChangePassword?: boolean;
};

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (!stored || !stored.startsWith("scrypt$")) return false;
  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const [, salt, hex] = parts;
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  const actual = crypto.scryptSync(password, salt, expected.length);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function readCookie(req: Request, name: string): string | null {
  const raw = req.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function sessionCookieHeader(token: string, maxAgeSeconds: number): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${secure}`;
}

export function clearSessionCookieHeader(): string {
  return `${sessionCookieHeader("", 0)}; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

export async function createSession(userId: string): Promise<{ token: string; maxAgeSeconds: number }> {
  await ensureReady();
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await pool.query(
    `INSERT INTO user_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3::timestamptz)`,
    [hashToken(token), userId, expiresAt]
  );
  return { token, maxAgeSeconds: Math.floor(SESSION_TTL_MS / 1000) };
}

export async function deleteSession(req: Request): Promise<void> {
  await ensureReady();
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return;
  await pool.query(`DELETE FROM user_sessions WHERE token_hash = $1`, [hashToken(token)]);
}

export function getSessionTokenHash(req: Request): string | null {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || token.length < 20) return null;
  return hashToken(token);
}

export async function getSessionUser(req: Request): Promise<AuthUser | null> {
  await ensureReady();
  const token = readCookie(req, SESSION_COOKIE);
  if (!token || token.length < 20) return null;
  const r = await pool.query(
    `SELECT u.id, u.email, u.full_name, u.role, u.must_change_password, u.is_active
     FROM user_sessions s
     JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1 AND s.expires_at > NOW()`,
    [hashToken(token)]
  );
  if (r.rowCount === 0) return null;
  const row = r.rows[0];
  if (row.is_active === false) return null;
  return {
    id: row.id as string,
    email: row.email as string,
    fullName: row.full_name as string,
    role: row.role as string,
    mustChangePassword: Boolean(row.must_change_password),
  };
}

export async function requireUser(req: Request): Promise<AuthUser> {
  const user = await getSessionUser(req);
  if (!user) throw new ApiError(401, "UNAUTHORIZED", "Oturum açmanız gerekiyor");
  return user;
}

export async function requireWriter(req: Request): Promise<AuthUser> {
  const user = await requireUser(req);
  if (user.role === "VIEWER") {
    throw new ApiError(
      403,
      "READ_ONLY_ACCOUNT",
      "İzleyici (demo) hesabı salt okunurdur; para girişi, çıkışı ve işlem değişikliği yapılamaz"
    );
  }
  return user;
}

export async function requireAdmin(req: Request): Promise<AuthUser> {
  const user = await requireUser(req);
  if (user.role !== "ADMIN") throw new ApiError(403, "FORBIDDEN", "Yönetici yetkisi gerekli");
  return user;
}
