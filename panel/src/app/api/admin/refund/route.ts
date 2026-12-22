import { refundTransaction } from "@shared/recovery";
import { requireAdmin } from "@/server/auth";
import { logAudit } from "@/server/audit";
import { errorResponse, json, readJson, reqString, reqUuid } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Gövde: { transactionId, reason }. SUCCESS işlem iade edilemez (409).
export async function POST(req: Request) {
  try {
    const admin = await requireAdmin(req);
    const body = await readJson(req);
    const transactionId = reqUuid(body.transactionId, "transactionId");
    const reason = reqString(body.reason, "reason", 300);
    const r = await refundTransaction(transactionId, reason);
    await logAudit(admin, "MANUAL_REFUND", "transactions", transactionId, reason);
    return json(r);
  } catch (e) {
    return errorResponse(e);
  }
}
