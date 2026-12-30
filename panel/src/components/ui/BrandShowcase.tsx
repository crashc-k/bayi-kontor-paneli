"use client";

import { Icon } from "@/components/ui/Icon";
import { BrandMark } from "@/components/ui/Visuals";
import { cx } from "@/components/ui/primitives";

export function brandImageOf(name: string | null | undefined): string | null {
  if (!name || name === "all") return null;
  const k = name.trim().toLowerCase();
  if (k.includes("turkcell")) return "/brands/turkcell.jpg";
  if (k.includes("vodafone")) return "/brands/vodafone.jpg";
  if (k.includes("telekom") && !k.includes("de")) return "/brands/turk-telekom.jpg";
  if (k.includes("pubg")) return "/brands/pubg.jpg";
  if (k.includes("tiktok")) return "/brands/tiktok.jpg";
  if (k.includes("imo")) return "/brands/imo.jpg";
  return null;
}

// Okuma yazma zorluğu çeken kullanıcılar için doğrudan büyük resme dokunarak marka/operatör seçimi.
export function BrandPickerCards({
  brands,
  selected,
  onSelect,
  allLabel,
}: {
  brands: string[];
  selected: string;
  onSelect: (b: string) => void;
  allLabel: string;
}) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
      <button
        type="button"
        onClick={() => onSelect("all")}
        aria-pressed={selected === "all"}
        className={cx(
          "relative flex h-24 flex-col items-center justify-center gap-1.5 overflow-hidden rounded-xl border p-2 text-center transition-all",
          selected === "all"
            ? "border-accent bg-accent-soft text-accent ring-2 ring-accent/30"
            : "border-line bg-surface-2 text-fg-muted hover:border-line-strong hover:text-fg"
        )}
      >
        <Icon name="list" className="size-6" />
        <span className="text-xs font-semibold">{allLabel}</span>
      </button>

      {brands.map((b) => {
        const img = brandImageOf(b);
        const active = selected === b;
        return (
          <button
            key={b}
            type="button"
            onClick={() => onSelect(b)}
            aria-pressed={active}
            className={cx(
              "group relative h-24 overflow-hidden rounded-xl border text-left transition-all",
              active ? "border-accent ring-2 ring-accent" : "border-line hover:border-line-strong"
            )}
          >
            {img ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={img}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="absolute inset-0 bg-surface-2" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/30 to-black/10" />
            <div className="relative flex h-full flex-col justify-between p-2.5">
              <div className="flex items-start justify-between">
                <BrandMark name={b} size="sm" className="shadow-sm ring-1 ring-white/30" />
                {active && (
                  <span className="grid size-5 place-items-center rounded-full bg-accent text-accent-fg shadow-sm">
                    <Icon name="check" className="size-3.5" />
                  </span>
                )}
              </div>
              <span className="truncate text-xs font-semibold text-white drop-shadow-xs">{b}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}

// Seçilen markanın görsel afişi ve paketlerin arkasındaki tematik arka plan katmanı.
export function BrandStage({ brand, children }: { brand: string; children: React.ReactNode }) {
  const img = brandImageOf(brand);
  if (!img) return <>{children}</>;

  return (
    <div className="relative overflow-hidden rounded-xl">
      {/* Seçili markanın resmi arka planda belirgin ama metin/fiyat okunurluğunu koruyarak görünür */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={img}
          alt=""
          className="size-full scale-105 object-cover opacity-[0.16] dark:opacity-[0.22]"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-surface/35 via-surface/70 to-surface/90" />
      </div>

      {/* Üstte net, büyük marka görsel afişi */}
      <div className="relative mb-4 h-28 overflow-hidden rounded-xl border border-line sm:h-32">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={img} alt={brand} className="size-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
        <div className="absolute inset-y-0 left-0 flex items-center gap-3 px-4">
          <BrandMark name={brand} size="lg" className="shadow-md ring-2 ring-white/40" />
          <span className="text-lg font-bold tracking-tight text-white drop-shadow-sm sm:text-xl">{brand}</span>
        </div>
      </div>

      <div className="relative">{children}</div>
    </div>
  );
}
