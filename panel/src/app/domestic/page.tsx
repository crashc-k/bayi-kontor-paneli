"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { PackageList } from "@/components/topup/PackageList";
import { PhoneInput, phoneNormalized, phoneValid } from "@/components/topup/PhoneInput";
import { TopupDialog } from "@/components/topup/TopupDialog";
import { Icon } from "@/components/ui/Icon";
import { BrandPickerCards, BrandStage } from "@/components/ui/BrandShowcase";
import { BrandMark, CategoryBadge } from "@/components/ui/Visuals";
import { Button, Card, Chip, Empty, ErrorState, Loading, PageHeader } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { CATEGORIES, categoryOf, DOMESTIC_OPERATORS, type Category } from "@/lib/categories";
import { money } from "@/lib/format";
import { detectTrOperator } from "@/lib/operatorDetect";
import { useAsync } from "@/lib/useAsync";

export default function DomesticPage() {
  return (
    <Suspense fallback={<Loading rows={6} />}>
      <DomesticInner />
    </Suspense>
  );
}

function DomesticInner() {
  const { user } = useAuth();
  const isViewer = user?.role === "VIEWER";
  const { t, lang } = usePrefs();
  const sp = useSearchParams();
  const pk = useAsync(() => api.packages({ type: "domestic" }), []);
  const favs = useAsync(() => api.favorites(), []);
  const [op, setOp] = useState<string>("all");
  const [cat, setCat] = useState<Category | "all">("all");
  const [pkgId, setPkgId] = useState<string | null>(null);
  const [phone, setPhone] = useState(sp.get("phone") ?? "");
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);
  const [savingFav, setSavingFav] = useState(false);
  const [favErr, setFavErr] = useState<unknown>(null);

  const all = useMemo(() => pk.data?.packages ?? [], [pk.data]);
  const trFavs = (favs.data?.favorites ?? []).filter((f) => /^05\d{9}$/.test(f.target_phone));
  const detectedOp = detectTrOperator(phone);
  // Operatör listesi: bilinen üç operatör + veride olup listede olmayanlar.
  const operators = [...new Set([...DOMESTIC_OPERATORS, ...all.map((p) => p.operator)])];
  const filtered = all.filter((p) => (op === "all" || p.operator === op) && (cat === "all" || categoryOf(p) === cat));
  const pkg = filtered.find((p) => p.id === pkgId) ?? null;
  const phoneOk = phoneValid("tr", phone, null);
  const ok = !!pkg && phoneOk;

  const saveFav = async () => {
    if (!phoneOk || savingFav || isViewer) return;
    const label = window.prompt("Favori için kısa ad (örn. Ahmet):")?.trim();
    if (!label) return;
    setSavingFav(true);
    setFavErr(null);
    try {
      await api.addFavorite({ label, targetPhone: phoneNormalized("tr", phone), packageId: pkg?.id ?? null });
      favs.reload();
    } catch (e) {
      setFavErr(e);
    } finally {
      setSavingFav(false);
    }
  };

  const removeFav = async (id: string) => {
    if (isViewer) return;
    try {
      await api.deleteFavorite(id);
      favs.reload();
    } catch (e) {
      setFavErr(e);
    }
  };

  return (
    <>
      <PageHeader title={t("dom.title")} subtitle={t("dom.subtitle")} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card bodyClass="p-4 sm:p-5 space-y-4">
          <div>
            <p id="op-label" className="mb-2 text-[13px] font-medium text-fg-muted">{t("dom.operators")}</p>
            <div role="group" aria-labelledby="op-label">
              <BrandPickerCards brands={operators} selected={op} onSelect={setOp} allLabel={t("common.all")} />
            </div>
          </div>
          <div>
            <p id="cat-label" className="mb-2 text-[13px] font-medium text-fg-muted">{t("dom.categories")}</p>
            <div role="group" aria-labelledby="cat-label" className="flex flex-wrap gap-2">
              {CATEGORIES.map((c) => (
                <Chip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>
                  <CategoryBadge category={c.id} size="xs" />
                  {t(c.label)}
                </Chip>
              ))}
            </div>
          </div>
          <div className="border-t border-line pt-4">
            <BrandStage brand={op}>
              {pk.loading ? (
                <Loading rows={6} label={t("pkg.loading")} />
              ) : pk.error ? (
                <ErrorState error={pk.error} onRetry={pk.reload} />
              ) : filtered.length === 0 ? (
                <Empty text={t("dom.emptyCat")} />
              ) : (
                <PackageList name="dom-pkg" legend={t("quick.package")} packages={filtered} value={pkgId} onChange={setPkgId} showOperator={op === "all"} />
              )}
            </BrandStage>
          </div>
        </Card>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <Card title={t("dom.form")} id="dom-form">
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                setTouched(true);
                if (ok) setOpen(true);
              }}
            >
              <div className="rounded-lg border border-dashed border-line-strong p-3">
                {pkg ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BrandMark name={pkg.operator} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{pkg.title}</p>
                        <p className="text-xs text-fg-subtle">{pkg.operator}</p>
                      </div>
                    </div>
                    <span className="num shrink-0 text-base font-semibold">{money(pkg.price, lang)}</span>
                  </div>
                ) : (
                  <p className="flex items-center gap-2 text-[13px] text-fg-muted">
                    <CategoryBadge category="tl" size="sm" />
                    {t("dom.pickPackage")}
                  </p>
                )}
              </div>
              {trFavs.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-medium text-fg-muted">Favori numaralar</p>
                  <div className="flex flex-wrap gap-1.5">
                    {trFavs.map((f) => (
                      <span
                        key={f.id}
                        className="inline-flex items-center overflow-hidden rounded-full border border-line bg-surface-2 text-xs hover:border-accent"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setPhone(f.target_phone);
                            if (f.package_id) setPkgId(f.package_id);
                            const det = detectTrOperator(f.target_phone);
                            if (det) setOp(det);
                          }}
                          className="px-2.5 py-1 hover:text-accent"
                        >
                          {f.label}
                        </button>
                        {!isViewer && (
                          <button
                            type="button"
                            onClick={() => void removeFav(f.id)}
                            title="Favoriyi sil"
                            aria-label={`${f.label} favorisini sil`}
                            className="border-l border-line px-1.5 py-1 text-fg-subtle hover:bg-err-soft hover:text-err"
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              <PhoneInput id="dom-phone" mode="tr" value={phone} onChange={setPhone} touched={touched} onBlur={() => setTouched(true)} />
              {detectedOp && detectedOp !== op && (
                <button
                  type="button"
                  onClick={() => setOp(detectedOp)}
                  className="text-xs font-medium text-accent hover:underline"
                >
                  Numaradan önerilen operatör: {detectedOp} (Uygula)
                </button>
              )}
              <div className="flex gap-2">
                <Button type="submit" variant="primary" className="flex-1" disabled={!ok}>
                  <Icon name="check" className="size-4" />
                  {t("quick.continue")}
                </Button>
                {phoneOk && !isViewer && (
                  <Button type="button" variant="secondary" onClick={saveFav} disabled={savingFav}>
                    Favori +
                  </Button>
                )}
              </div>
              {favErr !== null && (
                <p role="alert" className="rounded-lg bg-err-soft px-3 py-2 text-xs text-err">
                  Favori kaydedilemedi.
                </p>
              )}
            </form>
          </Card>
        </div>
      </div>
      <TopupDialog
        open={open}
        pkg={pkg}
        phone={phoneNormalized("tr", phone)}
        onClose={() => setOpen(false)}
        onFinished={() => {
          setPhone("");
          setTouched(false);
          setPkgId(null);
        }}
      />
    </>
  );
}
