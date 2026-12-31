import { createDepositRequest, listDepositRequests } from "@shared/features";
import { requireUser, requireWriter } from "@/server/auth";
import { shapeRequest } from "@/server/deposits";
import { ApiError, errorResponse, json, readJson, reqKey, reqString } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Havale bildirimi: { amount, bankReference, idempotencyKey } -> PENDING talep. BAKİYEYE DOKUNMAZ;
// kredi yalnız yönetici onayında (POST /api/admin/deposits/{id}/approve) verilir.
export async function POST(req: Request) {
  try {
    const userId = (await requireWriter(req)).id;
    const body = await readJson(req, 600_000);
    const amount = body.amount;
    if (typeof amount !== "string" && typeof amount !== "number") throw new ApiError(400, "INVALID_AMOUNT");
    if (Number(amount) > 1_000_000) throw new ApiError(400, "INVALID_AMOUNT", "Tek seferde en çok 1.000.000");
    const bankReference = reqString(body.bankReference, "bankReference", 64);
    if (bankReference.length < 3) throw new ApiError(400, "INVALID_BANKREFERENCE");
    const idempotencyKey = reqKey(body.idempotencyKey);
    let receiptData: string | null = null;
    if (body.receiptData !== undefined && body.receiptData !== null && body.receiptData !== "") {
      if (typeof body.receiptData !== "string") throw new ApiError(400, "INVALID_RECEIPT");
      const okPrefix = /^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,/i.test(body.receiptData);
      if (!okPrefix || body.receiptData.length > 450_000) {
        throw new ApiError(400, "INVALID_RECEIPT", "Dekont PNG, JPG, WEBP veya PDF olmalı (en çok ~300 KB)");
      }
      receiptData = body.receiptData;
    }
    const r = await createDepositRequest(userId, amount, bankReference, idempotencyKey, receiptData);
    return json({ duplicate: r.duplicate, request: shapeRequest(r.request) });
  } catch (e) {
    return errorResponse(e);
  }
}

// Kendi taleplerim (ADMIN ise tüm bayilerin talepleri): ?status=PENDING|APPROVED|REJECTED -> { requests[] }
export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const status = new URL(req.url).searchParams.get("status") || undefined;
    if (status && !["PENDING", "APPROVED", "REJECTED"].includes(status)) throw new ApiError(400, "INVALID_STATUS");
    const rows = await listDepositRequests({
      userId: user.role === "ADMIN" ? undefined : user.id,
      status,
      limit: 100,
    });
    return json({ requests: rows.map(shapeRequest) });
  } catch (e) {
    return errorResponse(e);
  }
}
