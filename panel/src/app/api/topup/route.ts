import { executeTopup } from "@shared/topupService";
import { pool } from "@/server/bootstrap";
import { requireWriter } from "@/server/auth";
import { demoModeFrom } from "@/server/guards";
import { ApiError, errorResponse, json, readJson, reqKey, reqUuid } from "@/server/http";
import { normalizePhone } from "@/server/phone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Gövde: { packageId, phone, idempotencyKey }. Simülasyon yalnız x-demo-mode başlığından (dev).
export async function POST(req: Request) {
  try {
    const userId = (await requireWriter(req)).id;
    const body = await readJson(req);
    const packageId = reqUuid(body.packageId, "packageId");
    const idempotencyKey = reqKey(body.idempotencyKey);
    const simulationMode = demoModeFrom(req);

    const p = await pool.query(`SELECT country_code, category FROM packages WHERE id = $1 AND is_active = TRUE`, [packageId]);
    if (p.rowCount === 0) throw new ApiError(404, "PACKAGE_NOT_FOUND");
    const isDigital = p.rows[0].category === "EPIN";
    let targetPhone: string;
    if (isDigital) {
      const raw = typeof body.phone === "string" ? body.phone.trim() : "";
      if (!/^[A-Za-z0-9._:@\-]{3,40}$/.test(raw)) {
        throw new ApiError(400, "INVALID_TARGET_ID", "Hedef ID 3-40 karakter olmalı (harf, rakam, _ . : @ -)");
      }
      targetPhone = raw;
    } else {
      targetPhone = normalizePhone(body.phone, p.rows[0].country_code as string);
    }

    // Alanlar tek tek seçilir; testHookBeforeFinalize asla verilmez.
    const result = await executeTopup({ userId, packageId, targetPhone, idempotencyKey, simulationMode });
    const t = result.transaction as Record<string, unknown>;
    const transaction = { id: t.id, status: t.status, provider_ref: t.provider_ref ?? null, error_message: t.error_message ?? null, amount: t.amount };
    return json({ duplicate: result.duplicate, transaction });
  } catch (e) {
    return errorResponse(e);
  }
}
