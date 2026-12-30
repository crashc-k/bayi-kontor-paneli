"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { PackageList } from "@/components/topup/PackageList";
import { TopupDialog } from "@/components/topup/TopupDialog";
import { Icon } from "@/components/ui/Icon";
import { BrandMark, CategoryBadge } from "@/components/ui/Visuals";
import { Button, Card, Chip, Empty, ErrorState, Field, inputCls, Loading, PageHeader } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

const TARGET_ID_RE = /^[A-Za-z0-9._:@\-]{3,40}$/;

export default function DigitalPage() {
  return (
    <Suspense fallback={<Loading rows={6} />}>
      <DigitalInner />
    </Suspense>
  );
}

function DigitalInner() {
  const { t, lang } = usePrefs();
  const sp = useSearchParams();
  const pk = useAsync(() => api.packages({ type: "digital" }), []);
  const [brand, setBrand] = useState<string>("all");
  const [pkgId, setPkgId] = useState<string | null>(null);
  const [targetId, setTargetId] = useState(sp.get("target") ?? "");
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);

  const all = useMemo(() => pk.data?.packages ?? [], [pk.data]);
  const brands = [...new Set(all.map((p) => p.operator))];
  const filtered = all.filter((p) => brand === "all" || p.operator === brand);
  const pkg = all.find((p) => p.id === pkgId) ?? null;
  const trimmed = targetId.trim();
  const idValid = TARGET_ID_RE.test(trimmed);
  const idErr = touched && trimmed && !idValid ? t("dig.targetInvalid") : null;
  const ok = !!pkg && idValid;

  return (
    <>
      <PageHeader title={t("dig.title")} subtitle={t("dig.subtitle")} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card bodyClass="p-4 sm:p-5 space-y-4">
          <div>
            <p id="dig-brand-label" className="mb-2 text-[13px] font-medium text-fg-muted">{t("dig.brands")}</p>
            <div role="group" aria-labelledby="dig-brand-label" className="flex flex-wrap gap-2">
              <Chip active={brand === "all"} onClick={() => setBrand("all")}>
                <CategoryBadge category="epin" size="xs" />
                {t("common.all")}
              </Chip>
              {brands.map((b) => (
                <Chip key={b} active={brand === b} onClick={() => setBrand(b)}>
                  <BrandMark name={b} size="xs" />
                  {b}
                </Chip>
              ))}
            </div>
          </div>
          <div className="border-t border-line pt-4">
            {pk.loading ? (
              <Loading rows={6} label={t("pkg.loading")} />
            ) : pk.error ? (
              <ErrorState error={pk.error} onRetry={pk.reload} />
            ) : filtered.length === 0 ? (
              <Empty text={t("dig.empty")} />
            ) : (
              <PackageList name="dig-pkg" legend={t("quick.package")} packages={filtered} value={pkgId} onChange={setPkgId} showOperator={brand === "all"} />
            )}
          </div>
        </Card>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <Card title={t("dig.form")} id="dig-form">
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
                    <CategoryBadge category="epin" size="sm" />
                    {t("dig.pickPackage")}
                  </p>
                )}
              </div>
              <Field id="dig-target" label={t("dig.targetLabel")} hint={t("dig.targetHint")} error={idErr}>
                <div className="relative">
                  <Icon name="gamepad" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
                  <input
                    id="dig-target"
                    type="text"
                    autoComplete="off"
                    maxLength={40}
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    onBlur={() => setTouched(true)}
                    aria-invalid={!!idErr}
                    aria-describedby={idErr ? "dig-target-err" : "dig-target-hint"}
                    placeholder={t("dig.targetPlaceholder")}
                    className={`${inputCls} pl-9 pr-9 font-mono`}
                  />
                  {idValid && (
                    <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full bg-ok-soft text-ok">
                      <Icon name="check" className="size-3.5" />
                    </span>
                  )}
                  {idErr && (
                    <span aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-full bg-err-soft text-err">
                      <Icon name="x" className="size-3.5" />
                    </span>
                  )}
                </div>
              </Field>
              <Button type="submit" variant="primary" className="w-full" disabled={!ok}>
                <Icon name="check" className="size-4" />
                {t("quick.continue")}
              </Button>
              <p className="text-xs text-fg-subtle">{t("dig.taxNote")}</p>
            </form>
          </Card>
        </div>
      </div>
      <TopupDialog
        open={open}
        pkg={pkg}
        phone={trimmed}
        onClose={() => setOpen(false)}
        onFinished={() => {
          setTargetId("");
          setTouched(false);
          setPkgId(null);
        }}
      />
    </>
  );
}
