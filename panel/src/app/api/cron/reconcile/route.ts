import crypto from "node:crypto";
import { reconcileStuckTransactions } from "@shared/recovery";
import { ensureReady } from "@/server/bootstrap";
import { ApiError, errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(req: Request): boolean {
  const secret = (process.env.CRON_SECRET ?? "").trim();
  if (!secret) {
    // Üretimde CRON_SECRET yoksa kesinlikle kapalı (fail-closed).
    if (process.env.NODE_ENV !== "production") return true;
    console.error("[cron] CRON_SECRET tanımlı değil: mutabakat ucu kapalı, takılı işlemler otomatik çözülmüyor.");
    return false;
  }
  const auth = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(auth);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function run(req: Request) {
  try {
    if (!isAuthorized(req)) throw new ApiError(401, "UNAUTHORIZED", "Geçersiz cron anahtarı");
    await ensureReady();
    const report = await reconcileStuckTransactions({ pendingOlderThanMinutes: 2, limit: 50 });
    return json({ ok: true, report });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function GET(req: Request) {
  return run(req);
}

export async function POST(req: Request) {
  return run(req);
}
