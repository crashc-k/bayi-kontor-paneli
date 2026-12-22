import { getTransactionDetail } from "@shared/features";
import { requireUser } from "@/server/auth";
import { errorResponse, json, reqUuid } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Tek işlem + durum geçmişi: { transaction, events[{status,note,created_at}], eventsDerived }.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = (await requireUser(req)).id;
    const { id } = await ctx.params;
    return json(await getTransactionDetail(userId, reqUuid(id, "id")));
  } catch (e) {
    return errorResponse(e);
  }
}
