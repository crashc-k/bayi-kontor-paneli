import type { Lang } from "@/i18n/dict";

const loc = (lang: Lang) => {
  if (lang === "en") return "en-GB";
  if (lang === "ar") return "ar-SA";
  if (lang === "fa") return "fa-AF";
  return "tr-TR";
};

// Para her zaman TRY; sayı biçimi dile göre (TR varsayılan: 1.234,56 ₺).
export function money(v: string | number | null | undefined, lang: Lang = "tr"): string {
  const n = typeof v === "number" ? v : Number(v ?? 0);
  return new Intl.NumberFormat(loc(lang), { style: "currency", currency: "TRY", currencyDisplay: "narrowSymbol", minimumFractionDigits: 2 }).format(
    Number.isFinite(n) ? n : 0
  );
}

export function dateTime(v: string | Date, lang: Lang = "tr"): string {
  return new Intl.DateTimeFormat(loc(lang), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  }).format(new Date(v));
}

export function shortDay(isoDay: string, lang: Lang = "tr"): string {
  // "YYYY-MM-DD" → "12 Ara Cmt"
  const [y, m, d] = isoDay.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat(loc(lang), { day: "numeric", month: "short", weekday: "short", timeZone: "UTC" }).format(dt);
}

export function percent(v: string | number, lang: Lang = "tr"): string {
  return new Intl.NumberFormat(loc(lang), { style: "percent", maximumFractionDigits: 1 }).format(Number(v) / 100);
}

export function formatPhone(p: string): string {
  if (/^05\d{9}$/.test(p)) return `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7, 9)} ${p.slice(9)}`;
  return p;
}

// İstanbul gününe göre bugünün YYYY-MM-DD'si (tarih süzgeci varsayılanı için)
export function todayIso(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());
}
