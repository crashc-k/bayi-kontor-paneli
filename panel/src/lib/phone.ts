// İstemci tarafı numara maskesi ve doğrulama. Sunucu ikizi: src/server/phone.ts (asıl karar orada).

export function maskTr(input: string): string {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("90") && d.length > 11) d = d.slice(2);
  if (d.length > 0 && d[0] !== "0") d = "0" + d;
  d = d.slice(0, 11);
  const parts = [d.slice(0, 4), d.slice(4, 7), d.slice(7, 9), d.slice(9, 11)].filter(Boolean);
  return parts.join(" ");
}

export function normalizeTr(masked: string): string {
  return masked.replace(/\D/g, "");
}

export function isValidTr(masked: string): boolean {
  return /^05\d{9}$/.test(normalizeTr(masked));
}

export function maskIntl(input: string, dial: string | null): string {
  const d = input.replace(/\D/g, "").slice(0, 15);
  if (!d) return dial ? `+${dial}` : "+";
  return `+${d}`;
}

export function normalizeIntl(v: string): string {
  return v.replace(/[\s\-()]/g, "");
}

export function isValidIntl(v: string, dial: string | null): boolean {
  const s = normalizeIntl(v);
  if (!/^\+[1-9]\d{7,14}$/.test(s)) return false;
  return dial ? s.startsWith(`+${dial}`) : true;
}
