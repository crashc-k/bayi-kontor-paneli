import { reconcileStuckTransactions, type ProviderStatus } from "@shared/recovery";
import { ensureReady } from "@/server/bootstrap";
import { requireDevOrLocal } from "@/server/guards";
import { ApiError, errorResponse, json, readJsonOptional } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Gövde (hepsi isteğe bağlı): { pendingOlderThanMinutes>=2, limit, providerMode }.
// providerMode (simüle sağlayıcı yanıtı) yalnız NODE_ENV!=production iken kabul edilir.
export async function POST(req: Request) {
  try {
    requireDevOrLocal();
    await ensureReady();
    const body = await readJsonOptional(req); // boş gövde serbest, bozuk JSON 400
    const opts: Parameters<typeof reconcileStuckTransactions>[0] = {};
    if (body.pendingOlderThanMinutes !== undefined) {
      if (typeof body.pendingOlderThanMinutes !== "number") throw new ApiError(400, "INVALID_PENDING_OLDER_THAN_MINUTES");
      opts.pendingOlderThanMinutes = body.pendingOlderThanMinutes;
    }
    if (body.limit !== undefined) {
      if (typeof body.limit !== "number") throw new ApiError(400, "INVALID_LIMIT");
      opts.limit = body.limit;
    }
    if (body.providerMode !== undefined && process.env.NODE_ENV !== "production") {
      if (!["SUCCESS", "FAILED", "UNKNOWN"].includes(body.providerMode as string)) throw new ApiError(400, "INVALID_PROVIDER_MODE");
      opts.providerMode = body.providerMode as ProviderStatus;
    }
    return json(await reconcileStuckTransactions(opts));
  } catch (e) {
    return errorResponse(e);
  }
}
