import { assertDbConfigured, isLocalDb } from "@/server/bootstrap";
import { errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    assertDbConfigured();
    return json({ ok: true, db: isLocalDb ? "local" : "neon" });
  } catch (e) {
    return errorResponse(e);
  }
}
