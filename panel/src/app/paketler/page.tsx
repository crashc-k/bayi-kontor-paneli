"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { PublicShell } from "@/components/public/PublicShell";
import { usePrefs } from "@/components/providers/Prefs";
import { Flag } from "@/components/ui/Flag";
import { Icon } from "@/components/ui/Icon";
import { BrandMark, CategoryBadge } from "@/components/ui/Visuals";
import { Chip, Empty, ErrorState, inputCls, Loading } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { categoryOf } from "@/lib/categories";
import { countryName } from "@/lib/countries";
import { money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

type Filter = "all" | "domestic" | "international" | "digital";

export default function PaketlerPage() {
  return (
    <PublicShell>
      <Suspense fallback={<Loading rows={6} />}>
        <PaketlerInner />
      </Suspense>
    </PublicShell>
  );
}

function PaketlerInner() {
  const { lang } = usePrefs();
  const isEn = lang === "en" || lang === "ar" || lang === "fa";
  const sp = useSearchParams();
  const initialType = sp.get("type");
  const [filter, setFilter] = useState<Filter>(
    initialType === "domestic" || initialType === "international" || initialType === "digital" ? initialType : "all"
  );
  const [q, setQ] = useState("");
  const pk = useAsync(() => api.publicCatalog({ type: filter === "all" ? undefined : filter, q: q.trim() || undefined }), [filter, q]);

  const items = useMemo(() => pk.data?.packages ?? [], [pk.data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {isEn ? "Package Catalog" : "Paket Kataloğu"}
          </h1>
          <p className="mt-1 text-sm text-fg-muted">
            {isEn
              ? "Browse active domestic, international and digital packages with current sale prices."
              : "Aktif yurtiçi kontör, uluslararası ve oyun/E-Pin paketlerinin güncel satış fiyatlarını inceleyin."}
          </p>
        </div>
        <Link
          href="/login"
          className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-fg hover:opacity-90"
        >
          {isEn ? "Sign in to top up" : "Yükleme yapmak için giriş yap"}
        </Link>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ["all", isEn ? "All" : "Tümü"],
              ["domestic", isEn ? "Domestic" : "Yurtiçi Kontör"],
              ["international", isEn ? "International" : "Uluslararası"],
              ["digital", isEn ? "Games & E-Pin" : "Oyun & Dijital"],
            ] as [Filter, string][]
          ).map(([id, label]) => (
            <Chip key={id} active={filter === id} onClick={() => setFilter(id)}>
              {label}
            </Chip>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Icon name="search" className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={isEn ? "Search operator or package…" : "Operatör veya paket ara…"}
            className={`${inputCls} ps-9`}
          />
        </div>
      </div>

      {pk.loading && !pk.data ? (
        <Loading rows={6} />
      ) : pk.error ? (
        <ErrorState error={pk.error} onRetry={pk.reload} />
      ) : items.length === 0 ? (
        <Empty text={isEn ? "No packages match your filter." : "Filtrenize uygun paket bulunamadı."} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((p) => {
            const cat = categoryOf(p);
            return (
              <article
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 transition-colors hover:border-line-strong"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <BrandMark name={p.operator} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{p.title}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
                      <span>{p.operator}</span>
                      {p.type === "international" && (
                        <>
                          <span>·</span>
                          <Flag code={p.countryCode} />
                          <span>{countryName(p.countryCode, lang)}</span>
                        </>
                      )}
                      {p.type === "digital" && <CategoryBadge category="epin" size="xs" />}
                      {p.type !== "digital" && cat !== "other" && <CategoryBadge category={cat} size="xs" />}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-end">
                  <p className="num text-base font-bold text-accent">{money(p.price, lang)}</p>
                  <p className="text-[10px] text-fg-subtle">{isEn ? "Sale price" : "Satış fiyatı"}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
