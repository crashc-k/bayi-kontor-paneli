import { getDashboardSummary } from "@shared/features";
import { requireUser } from "@/server/auth";
import { errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    return json(await getDashboardSummary(user.id));
  } catch (e) {
    return errorResponse(e);
  }
}
