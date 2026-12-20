import { refundTransaction } from "@shared/recovery";
import { ensureReady } from "@/server/bootstrap";
import { requireDevOrLocal } from "@/server/guards";
import { errorResponse, json, readJson, reqString, reqUuid } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Gövde: { transactionId, reason }. SUCCESS işlem iade edilemez (409).
export async function POST(req: Request) {
  try {
    requireDevOrLocal();
    await ensureReady();
    const body = await readJson(req);
    const transactionId = reqUuid(body.transactionId, "transactionId");
    const reason = reqString(body.reason, "reason", 300);
    return json(await refundTransaction(transactionId, reason));
  } catch (e) {
    return errorResponse(e);
  }
}
