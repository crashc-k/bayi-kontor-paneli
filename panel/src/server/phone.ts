import { dialCode } from "@/lib/countries";
import { ApiError } from "./http";

// Ülke telefon kodu tek kaynağı: src/lib/countries.ts (istemci de aynı tabloyu kullanır).

// TR: 05XXXXXXXXX (11 hane). Uluslararası: E.164 (+, 8-15 hane) ve biliniyorsa ülke kodu eşleşmeli.
export function normalizePhone(raw: unknown, countryCode: string): string {
  if (typeof raw !== "string") throw new ApiError(400, "INVALID_PHONE");
  const s = raw.replace(/[\s\-()]/g, "");
  if (countryCode === "TR") {
    if (!/^05\d{9}$/.test(s)) throw new ApiError(400, "INVALID_PHONE", "Türkiye numarası 05XXXXXXXXX biçiminde olmalı");
    return s;
  }
  if (!/^\+[1-9]\d{7,14}$/.test(s)) throw new ApiError(400, "INVALID_PHONE", "Uluslararası numara E.164 olmalı (+905...)");
  const dial = dialCode(countryCode);
  if (dial && !s.startsWith(`+${dial}`)) {
    throw new ApiError(400, "INVALID_PHONE", `${countryCode} numarası +${dial} ile başlamalı`);
  }
  return s;
}
