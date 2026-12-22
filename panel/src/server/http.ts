import { NextResponse } from "next/server";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message?: string) {
    super(message ?? code);
  }
}

const STATUS_BY_CODE: Record<string, number> = {
  INSUFFICIENT_BALANCE: 402,
  WALLET_NOT_FOUND: 404,
  PACKAGE_NOT_FOUND: 404,
  TRANSACTION_NOT_FOUND: 404,
  IDEMPOTENCY_KEY_CONFLICT: 409,
  IDEMPOTENCY_KEY_REUSE: 409,
  IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_AMOUNT: 409,
  TRANSACTION_ALREADY_REFUNDED: 409,
  DUPLICATE_BANK_REFERENCE: 409,
  IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REFERENCE: 409,
  DEPOSIT_REQUEST_NOT_FOUND: 404,
  DEPOSIT_REQUEST_NOT_PENDING: 409,
  REASON_REQUIRED: 400,
  PROVIDER_REF_REQUIRED: 400,
};

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function errorResponse(err: unknown) {
  if (err instanceof ApiError) {
    return json({ error: { code: err.code, message: err.message } }, err.status);
  }
  const raw = err instanceof Error ? err.message : "";
  const code = raw.split(":")[0];
  const known =
    STATUS_BY_CODE[code] ??
    (code.startsWith("INVALID_") ? 400 : code.startsWith("TRANSACTION_NOT_") ? 409 : undefined);
  if (known) return json({ error: { code, message: raw } }, known);
  // Beklenmeyen hata: ayrıntı sunucu günlüğüne, istemciye genel mesaj.
  console.error("[api] beklenmeyen hata:", err);
  return json({ error: { code: "INTERNAL_ERROR", message: "Beklenmeyen sunucu hatası" } }, 500);
}

export async function readJson(req: Request, maxBytes = 10_000): Promise<Record<string, unknown>> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new ApiError(413, "BODY_TOO_LARGE");
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new ApiError(400, "INVALID_BODY");
  }
  return body as Record<string, unknown>;
}

// Gövde isteğe bağlı: boş gövde = {}; dolu ama bozuk JSON = 400.
export async function readJsonOptional(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > 10_000) throw new ApiError(413, "BODY_TOO_LARGE");
  if (!text.trim()) return {};
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new ApiError(400, "INVALID_JSON");
  }
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new ApiError(400, "INVALID_BODY");
  return body as Record<string, unknown>;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY_RE = /^[A-Za-z0-9_.:\-]{8,200}$/;

export function reqString(v: unknown, field: string, max = 200): string {
  if (typeof v !== "string" || !v.trim() || v.length > max) throw new ApiError(400, `INVALID_${field.toUpperCase()}`);
  return v.trim();
}
export function reqUuid(v: unknown, field: string): string {
  const s = reqString(v, field, 36);
  if (!UUID_RE.test(s)) throw new ApiError(400, `INVALID_${field.toUpperCase()}`);
  return s;
}
export function reqKey(v: unknown): string {
  if (typeof v !== "string" || !KEY_RE.test(v)) throw new ApiError(400, "INVALID_IDEMPOTENCY_KEY", "8-200 karakter: harf, rakam, _ . : -");
  return v;
}

// Sorgu parametresi tam sayı (boş = undefined)
export function optInt(sp: URLSearchParams, name: string): number | undefined {
  const v = sp.get(name);
  if (v === null || v === "") return undefined;
  if (!/^\d{1,9}$/.test(v)) throw new ApiError(400, `INVALID_${name.toUpperCase()}`);
  return Number(v);
}
