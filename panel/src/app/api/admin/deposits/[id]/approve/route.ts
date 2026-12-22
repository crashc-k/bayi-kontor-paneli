import { approveDepositRequest } from "@shared/features";
import { requireAdmin } from "@/server/auth";
import { logAudit } from "@/server/audit";
import { shapeRequest } from "@/server/deposits";
import { ApiError, errorResponse, json, readJsonOptional, reqUuid } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Gövde isteğe bağlı: { note }. Durum kilit altında doğrulanır; ikinci istek 409 DEPOSIT_REQUEST_NOT_PENDING.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireAdmin(req);
    const id = reqUuid((await ctx.params).id, "id");
    const body = await readJsonOptional(req);
    if (body.note !== undefined && (typeof body.note !== "string" || body.note.length > 200)) throw new ApiError(400, "INVALID_NOTE");
    const r = await approveDepositRequest(id, body.note as string | undefined);
    await logAudit(admin, "DEPOSIT_APPROVE", "wallet_deposit_requests", id, (body.note as string | undefined) ?? r.request.bank_reference);
    return json({ request: shapeRequest(r.request), balanceAfter: r.credit.balanceAfter });
  } catch (e) {
    return errorResponse(e);
  }
}
