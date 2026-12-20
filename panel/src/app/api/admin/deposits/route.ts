import { listDepositRequests } from "@shared/features";
import { ensureReady } from "@/server/bootstrap";
import { shapeRequest } from "@/server/deposits";
import { requireDevOrLocal } from "@/server/guards";
import { ApiError, errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Yönetici: tüm havale talepleri. ?status=PENDING|APPROVED|REJECTED
export async function GET(req: Request) {
  try {
    requireDevOrLocal();
    await ensureReady();
    const status = new URL(req.url).searchParams.get("status") || undefined;
    if (status && !["PENDING", "APPROVED", "REJECTED"].includes(status)) throw new ApiError(400, "INVALID_STATUS");
    const rows = await listDepositRequests({ status, limit: 200 });
    return json({ requests: rows.map(shapeRequest) });
  } catch (e) {
    return errorResponse(e);
  }
}
