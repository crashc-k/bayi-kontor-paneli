import { listProviderStatuses } from "@shared/providers/index";
import { requireAdmin } from "@/server/auth";
import { errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Yönetici: hangi sağlayıcıların ortam değişkenleriyle bağlı olduğunu gösterir (gizli anahtar döndürmez).
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    return json({ providers: listProviderStatuses() });
  } catch (e) {
    return errorResponse(e);
  }
}
