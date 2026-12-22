// Türkiye GSM önek tahmini (numara taşıma olabileceğinden öneri olarak sunulur, kullanıcı değiştirebilir).
export function detectTrOperator(raw: string): "Turkcell" | "Vodafone" | "Türk Telekom" | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length < 4) return null;
  const prefix = digits.startsWith("0") ? digits.slice(0, 4) : `0${digits.slice(0, 3)}`;
  if (/^053\d$/.test(prefix)) return "Turkcell";
  if (/^054\d$/.test(prefix)) return "Vodafone";
  if (/^050\d$/.test(prefix) || /^055\d$/.test(prefix)) return "Türk Telekom";
  return null;
}

const DIAL_TO_COUNTRY: [string, string][] = [
  ["+994", "AZ"],
  ["+966", "SA"],
  ["+92", "PK"],
  ["+49", "DE"],
  ["+93", "AF"],
];

export function detectCountryByDial(raw: string): string | null {
  const clean = raw.replace(/[\s\-()]/g, "");
  if (!clean.startsWith("+")) return null;
  for (const [dial, code] of DIAL_TO_COUNTRY) {
    if (clean.startsWith(dial)) return code;
  }
  return null;
}
