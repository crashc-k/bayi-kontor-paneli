import { pool, ensureReady } from "@/server/bootstrap";
import { createSession, sessionCookieHeader, verifyPassword } from "@/server/auth";
import { ApiError, errorResponse, json, readJson, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await ensureReady();
    const body = await readJson(req);
    const email = reqString(body.email, "email", 200).toLowerCase();
    const password = typeof body.password === "string" ? body.password : "";
    if (!password || password.length > 200) throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");

    const r = await pool.query(
      `SELECT id, email, full_name, role, password_hash FROM users WHERE lower(email) = $1`,
      [email]
    );
    if (r.rowCount === 0) throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    const u = r.rows[0];
    if (!verifyPassword(password, u.password_hash as string | null)) {
      throw new ApiError(401, "INVALID_CREDENTIALS", "E-posta veya şifre hatalı");
    }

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
