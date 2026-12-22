import { isLocalDb } from "@/server/bootstrap";
import { json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return json({ ok: true, db: isLocalDb ? "local" : "neon" });
}
