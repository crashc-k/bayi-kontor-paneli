import { isIP } from "node:net";
import { ensureReady, pool } from "@/server/bootstrap";
import { consumeAttempt } from "@/server/rateLimit";
import { ApiError, errorResponse, json, readJson, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "";
  return isIP(fwd) ? fwd : "local";
}

// Halka açık bayilik başvuru formu (IP başına 15 dk / 5 başvuru sınırı)
export async function POST(req: Request) {
  try {
    await ensureReady();
    await consumeAttempt(`app|${clientIp(req)}`, 5);

    const body = await readJson(req);
    const fullName = reqString(body.fullName, "fullName", 120);
    const phone = reqString(body.phone, "phone", 40);
    const emailRaw = reqString(body.email, "email", 200).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
      throw new ApiError(400, "INVALID_EMAIL_FORMAT", "Geçerli bir e-posta adresi girin");
    }
    const cleanPhoneDigits = phone.replace(/\D/g, "");
    if (cleanPhoneDigits.length < 7 || cleanPhoneDigits.length > 16) {
      throw new ApiError(400, "INVALID_PHONE", "Geçerli bir telefon numarası girin");
    }

    const companyName =
      typeof body.companyName === "string" && body.companyName.trim() ? body.companyName.trim().slice(0, 120) : null;
    const city = typeof body.city === "string" && body.city.trim() ? body.city.trim().slice(0, 80) : null;
    const message = typeof body.message === "string" && body.message.trim() ? body.message.trim().slice(0, 1000) : null;

    const r = await pool.query(
      `INSERT INTO dealer_applications (full_name, company_name, phone, email, city, message)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, status, created_at`,
      [fullName, companyName, phone.trim(), emailRaw, city, message]
    );

    return json({ application: r.rows[0] }, 201);
  } catch (e) {
    return errorResponse(e);
  }
}
