"use client";

import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { BrandMark, CategoryBadge } from "@/components/ui/Visuals";
import { cx } from "@/components/ui/primitives";
import type { DictKey } from "@/i18n/dict";
import type { Pkg } from "@/lib/api";
import { categoryOf } from "@/lib/categories";
import { money } from "@/lib/format";

// Paket seçimi: yerli radyo düğmeleri (ok tuşlarıyla gezilir, ekran okuyucu grup adını okur).
export function PackageList({
  name,
  legend,
  packages,
  value,
  onChange,
  showOperator = false,
  columns = "sm:grid-cols-2",
}: {
  name: string;
  legend: string;
  packages: Pkg[];
  value: string | null;
  onChange: (id: string) => void;
  showOperator?: boolean;
  columns?: string;
}) {
  const { t, lang } = usePrefs();
  return (
    <fieldset>
      <legend className="sr-only">{legend}</legend>
      <div className={cx("grid gap-2", columns)}>
        {packages.map((p) => {
          const checked = value === p.id;
          const cat = categoryOf(p);
          return (
            <label
              key={p.id}
              className={cx(
                "relative flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
                checked ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-line-strong"
              )}
            >
              <input type="radio" name={name} value={p.id} checked={checked} onChange={() => onChange(p.id)} className="sr-only" />
              <span className="relative shrink-0">
                <CategoryBadge category={cat} size="md" />
                {showOperator && (
                  <BrandMark
                    name={p.operator}
                    size="xs"
                    className="absolute -bottom-1 -right-1 ring-2 ring-surface"
                  />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium leading-snug">{p.title}</span>
                <span className="mt-0.5 block text-xs text-fg-subtle">
                  {[showOperator ? p.operator : null, p.type === "domestic" || cat !== "tl" ? t(`cat.${cat}` as DictKey) : null].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="num text-right text-sm font-semibold">{money(p.price, lang)}</span>
                <span
                  aria-hidden="true"
                  className={cx("grid size-5 place-items-center rounded-full border", checked ? "border-accent bg-accent text-accent-fg" : "border-line-strong")}
                >
                  {checked && <Icon name="check" className="size-3" />}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
