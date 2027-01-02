// Ülke adı + telefon kodu TEK KAYNAĞI: istemci (maske/etiket) ve sunucu (src/server/phone.ts doğrulaması) aynı tabloyu kullanır.
// Liste paket verisinden türetilir; burada yalnız etiket ve kod var. Bayrak: components/ui/Flag.tsx (yerel SVG).

const COUNTRIES: Record<string, { tr: string; en: string; dial: string }> = {
  TR: { tr: "Türkiye", en: "Türkiye", dial: "90" },
  PK: { tr: "Pakistan", en: "Pakistan", dial: "92" },
  AZ: { tr: "Azerbaycan", en: "Azerbaijan", dial: "994" },
  DE: { tr: "Almanya", en: "Germany", dial: "49" },
  SA: { tr: "Suudi Arabistan", en: "Saudi Arabia", dial: "966" },
  AF: { tr: "Afganistan", en: "Afghanistan", dial: "93" },
  AE: { tr: "Birleşik Arap Emirlikleri", en: "United Arab Emirates", dial: "971" },
  IN: { tr: "Hindistan", en: "India", dial: "91" },
  BD: { tr: "Bangladeş", en: "Bangladesh", dial: "880" },
  US: { tr: "ABD", en: "United States", dial: "1" },
  GB: { tr: "Birleşik Krallık", en: "United Kingdom", dial: "44" },
};

export function countryName(code: string, lang: string = "tr"): string {
  const key = lang === "en" || lang === "ar" || lang === "fa" ? "en" : "tr";
  return COUNTRIES[code]?.[key] ?? code;
}

export function dialCode(code: string): string | null {
  return COUNTRIES[code]?.dial ?? null;
}
