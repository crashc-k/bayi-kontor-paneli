import type { DictKey } from "@/i18n/dict";
import type { ApiCategory } from "@/lib/api";

// Kategori sunucudan gelir (packages.category). Boş (NULL) kategori "Diğer" olarak gösterilir; başlıktan tahmin yok.
export type Category = "voice" | "sms" | "data" | "mixed" | "tl" | "epin" | "other";

export const CATEGORIES: { id: Category | "all"; label: DictKey }[] = [
  { id: "all", label: "cat.all" },
  { id: "voice", label: "cat.voice" },
  { id: "sms", label: "cat.sms" },
  { id: "data", label: "cat.data" },
  { id: "mixed", label: "cat.mixed" },
  { id: "tl", label: "cat.tl" },
  { id: "other", label: "cat.other" },
];

const MAP: Record<ApiCategory, Category> = {
  VOICE: "voice",
  SMS: "sms",
  DATA: "data",
  MIXED: "mixed",
  TOPUP: "tl",
  EPIN: "epin",
};

export function categoryOf(p: { category?: ApiCategory | null }): Category {
  return (p.category && MAP[p.category]) || "other";
}

export const DOMESTIC_OPERATORS = ["Turkcell", "Vodafone", "Türk Telekom", "BİMcell", "PTTcell"] as const;
