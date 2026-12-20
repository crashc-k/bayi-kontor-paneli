import { getDashboardSummary } from "@shared/features";
import { currentUserId } from "@/server/bootstrap";
import { errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return json(await getDashboardSummary(await currentUserId()));
  } catch (e) {
    return errorResponse(e);
  }
}
