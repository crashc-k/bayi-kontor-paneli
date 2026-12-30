"use client";

import { cx } from "@/components/ui/primitives";
import type { Category } from "@/lib/categories";

type Size = "xs" | "sm" | "md" | "lg";

const BOX: Record<Size, string> = {
  xs: "size-5 rounded-md",
  sm: "size-6 rounded-md",
  md: "size-9 rounded-lg",
  lg: "size-11 rounded-xl",
};

const ICON: Record<Size, string> = {
  xs: "size-3.5",
  sm: "size-4",
  md: "size-5",
  lg: "size-6",
};

// Operatör ve dijital marka amblemleri: okuma yazma bilmeden de renk ve şekilden anında tanınır.
export function BrandMark({ name, size = "sm", className }: { name: string; size?: Size; className?: string }) {
  const key = name.trim().toLowerCase();

  // Turkcell: sarı zemin + lacivert sinyal halkaları
  if (key.includes("turkcell")) {
    return (
      <span
        aria-hidden="true"
        className={cx("inline-grid shrink-0 place-items-center bg-[#FFC900] text-[#00338D] ring-1 ring-black/10", BOX[size], className)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" className={ICON[size]}>
          <circle cx="12" cy="15" r="2.2" fill="currentColor" stroke="none" />
          <path d="M8.5 11.5a5 5 0 0 1 7 0" />
          <path d="M5.5 8.5a9.2 9.2 0 0 1 13 0" />
        </svg>
      </span>
    );
  }

  // Vodafone: kırmızı zemin + beyaz konuşma/damla simgesi
  if (key.includes("vodafone")) {
    return (
      <span
        aria-hidden="true"
        className={cx("inline-grid shrink-0 place-items-center bg-[#E60000] text-white", BOX[size], className)}
      >
        <svg viewBox="0 0 24 24" fill="currentColor" className={ICON[size]}>
          <path d="M12.6 4.5c-4.2 0-7.1 3.3-7.1 7.4 0 3.7 2.8 6.8 6.6 6.8 3.1 0 5.5-2.1 5.5-5 0-2.5-1.8-4.4-4.2-4.4-.6 0-1.2.1-1.6.3.3-2 1.8-3.4 3.7-3.7V4.7c-.9-.1-1.9-.2-2.9-.2z" />
        </svg>
      </span>
    );
  }

  // Türk Telekom: turkuaz/lacivert dalga amblemi
  if (key.includes("telekom") && !key.includes("de")) {
    return (
      <span
        aria-hidden="true"
        className={cx("inline-grid shrink-0 place-items-center bg-[#00A9CE] text-[#002855]", BOX[size], className)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" className={ICON[size]}>
          <path d="M4 9c3-3 6-3 8 0s5 3 8 0" />
          <path d="M4 15c3-3 6-3 8 0s5 3 8 0" stroke="#ffffff" />
        </svg>
      </span>
    );
  }

  // PUBG Mobile: altın/amber zemin + nişangah/kask simgesi
  if (key.includes("pubg")) {
    return (
      <span
        aria-hidden="true"
        className={cx("inline-grid shrink-0 place-items-center bg-[#D97706] text-white", BOX[size], className)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className={ICON[size]}>
          <circle cx="12" cy="12" r="6.5" />
          <path d="M12 3v3.5M12 17.5V21M3 12h3.5M17.5 12H21" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
        </svg>
      </span>
    );
  }

  // TikTok: koyu zemin + cyan/pembe müzik notası
  if (key.includes("tiktok")) {
    return (
      <span
        aria-hidden="true"
        className={cx("inline-grid shrink-0 place-items-center bg-[#111827] text-white", BOX[size], className)}
      >
        <svg viewBox="0 0 24 24" fill="none" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" className={ICON[size]}>
          <path d="M14 5v9.5a3.5 3.5 0 1 1-2.5-3.35" stroke="#25F4EE" />
          <path d="M14 5c1 2.2 2.7 3.5 5 3.8" stroke="#FE2C55" />
        </svg>
      </span>
    );
  }

  // Imo: mavi zemin + video/sohbet balonu
  if (key.includes("imo")) {
    return (
      <span
        aria-hidden="true"
        className={cx("inline-grid shrink-0 place-items-center bg-[#0284C7] text-white", BOX[size], className)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={ICON[size]}>
          <rect x="3.5" y="7" width="12" height="10" rx="2.5" />
          <path d="m15.5 10.5 5-2.5v8l-5-2.5z" fill="currentColor" stroke="none" />
        </svg>
      </span>
    );
  }

  // Uluslararası operatörler için renkli ayırt edici harf rozeti
  const palette: [string, string][] = [
    ["jazz", "bg-[#B91C1C] text-white"],
    ["zong", "bg-[#15803D] text-white"],
    ["azercell", "bg-[#6D28D9] text-white"],
    ["telekom de", "bg-[#E20074] text-white"],
    ["stc", "bg-[#4F008C] text-white"],
    ["roshan", "bg-[#DC2626] text-white"],
  ];
  const tone = palette.find(([k]) => key.includes(k))?.[1] ?? "bg-accent text-accent-fg";
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";

  return (
    <span
      aria-hidden="true"
      className={cx("inline-grid shrink-0 place-items-center font-bold tracking-tight", tone, BOX[size], size === "xs" ? "text-[9px]" : size === "sm" ? "text-[10px]" : "text-xs", className)}
    >
      {initials}
    </span>
  );
}

// Kategori piktogramı: yazı okumadan TL / İnternet / Konuşma / SMS / Karma / Oyun-Epin seçimi için.
export function CategoryBadge({
  category,
  size = "md",
  className,
}: {
  category: Category | "all";
  size?: Size;
  className?: string;
}) {
  if (category === "data") {
    return (
      <span aria-hidden="true" className={cx("inline-grid shrink-0 place-items-center bg-[#0284C7]/15 text-[#0369A1] dark:bg-[#38BDF8]/20 dark:text-[#7DD3FC]", BOX[size], className)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className={ICON[size]}>
          <path d="M5 12.5a10 10 0 0 1 14 0" />
          <path d="M8.5 15.8a5.5 5.5 0 0 1 7 0" />
          <circle cx="12" cy="19" r="1.4" fill="currentColor" stroke="none" />
          <path d="M2.5 9.2a14 14 0 0 1 19 0" />
        </svg>
      </span>
    );
  }

  if (category === "voice") {
    return (
      <span aria-hidden="true" className={cx("inline-grid shrink-0 place-items-center bg-[#16A34A]/15 text-[#15803D] dark:bg-[#4ADE80]/20 dark:text-[#86EFAC]", BOX[size], className)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" className={ICON[size]}>
          <path d="M6.5 4.5h3l1.3 4-2 1.5a11 11 0 0 0 5.2 5.2l1.5-2 4 1.3v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.7a2 2 0 0 1 2-2.2z" />
          <path d="M15 5a4 4 0 0 1 4 4" />
        </svg>
      </span>
    );
  }

  if (category === "sms") {
    return (
      <span aria-hidden="true" className={cx("inline-grid shrink-0 place-items-center bg-[#7C3AED]/15 text-[#6D28D9] dark:bg-[#A78BFA]/20 dark:text-[#DDD6FE]", BOX[size], className)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" className={ICON[size]}>
          <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H9l-5 4z" />
          <path d="M8 9h8M8 12.5h5" />
        </svg>
      </span>
    );
  }

  if (category === "mixed") {
    return (
      <span aria-hidden="true" className={cx("inline-grid shrink-0 place-items-center bg-[#0F766E]/15 text-[#0F766E] dark:bg-[#2DD4BF]/20 dark:text-[#5EEAD4]", BOX[size], className)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={ICON[size]}>
          <rect x="3.5" y="3.5" width="7.5" height="7.5" rx="1.8" />
          <rect x="13" y="3.5" width="7.5" height="7.5" rx="1.8" />
          <rect x="3.5" y="13" width="7.5" height="7.5" rx="1.8" />
          <path d="M16.75 13.5v6.5M13.5 16.75H20" />
        </svg>
      </span>
    );
  }

  if (category === "tl") {
    return (
      <span aria-hidden="true" className={cx("inline-grid shrink-0 place-items-center bg-[#D97706]/15 text-[#B45309] dark:bg-[#FBBF24]/20 dark:text-[#FDE68A]", BOX[size], className)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" className={ICON[size]}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M10 7.5v9c2.8 0 4.5-1.2 5-3.5M8.2 11.2l5.2-1.4M8.2 13.7l5.2-1.4" />
        </svg>
      </span>
    );
  }

  if (category === "epin") {
    return (
      <span aria-hidden="true" className={cx("inline-grid shrink-0 place-items-center bg-[#4F46E5]/15 text-[#4338CA] dark:bg-[#818CF8]/20 dark:text-[#C7D2FE]", BOX[size], className)}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" className={ICON[size]}>
          <path d="M6 11h4m-2-2v4m7-1h.01M18 10h.01M7 6h10a4 4 0 0 1 3.9 4.9l-1 4.5A3 3 0 0 1 17 17.8a2.5 2.5 0 0 1-2-1l-1-1.3h-4l-1 1.3a2.5 2.5 0 0 1-2 1 3 3 0 0 1-2.9-2.4l-1-4.5A4 4 0 0 1 7 6z" />
        </svg>
      </span>
    );
  }

  return (
    <span aria-hidden="true" className={cx("inline-grid shrink-0 place-items-center bg-surface-2 text-fg-muted", BOX[size], className)}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={ICON[size]}>
        <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
        <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
        <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
        <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
      </svg>
    </span>
  );
}
