import { ApiError } from "./http";
import { isLocalDb } from "./bootstrap";

export type DemoMode = "SUCCESS" | "FORCE_FAIL" | "FORCE_TIMEOUT";

// x-demo-mode yalnız NODE_ENV!=production iken dikkate alınır. Başka alan/gövde simülasyon belirleyemez.
export function demoModeFrom(req: Request): DemoMode {
  const h = req.headers.get("x-demo-mode");
  if (h === null || process.env.NODE_ENV === "production") return "SUCCESS";
  if (h === "SUCCESS" || h === "FORCE_FAIL" || h === "FORCE_TIMEOUT") return h;
  throw new ApiError(400, "INVALID_DEMO_MODE", "x-demo-mode: SUCCESS | FORCE_FAIL | FORCE_TIMEOUT");
}

// Yönetici uçları yalnız yerel DB ya da geliştirme ortamında açık (gerçek auth yok).
export function requireDevOrLocal() {
  if (!isLocalDb && process.env.NODE_ENV === "production") {
    throw new ApiError(403, "ADMIN_DISABLED", "Yönetici uçları bu ortamda kapalı");
  }
}
