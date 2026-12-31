import { clearSessionCookieHeader, deleteSession } from "@/server/auth";
import { errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    await deleteSession(req).catch(() => undefined);
    const res = json({ ok: true });
    res.headers.set("Set-Cookie", clearSessionCookieHeader());
    return res;
  } catch (e) {
    const res = errorResponse(e);
    res.headers.set("Set-Cookie", clearSessionCookieHeader());
    return res;
  }
}
