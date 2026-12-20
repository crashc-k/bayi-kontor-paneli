"use client";

import { useMemo, useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { PackageList } from "@/components/topup/PackageList";
import { PhoneInput, phoneNormalized, phoneValid } from "@/components/topup/PhoneInput";
import { TopupDialog } from "@/components/topup/TopupDialog";
import { Button, Card, Chip, Empty, ErrorState, Loading, PageHeader } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { CATEGORIES, categoryOf, DOMESTIC_OPERATORS, type Category } from "@/lib/categories";
import { money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

export default function DomesticPage() {
  const { t, lang } = usePrefs();
  const pk = useAsync(() => api.packages({ type: "domestic" }), []);
  const [op, setOp] = useState<string>("all");
  const [cat, setCat] = useState<Category | "all">("all");
  const [pkgId, setPkgId] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);

  const all = useMemo(() => pk.data?.packages ?? [], [pk.data]);
  // Operatör listesi: bilinen üç operatör + veride olup listede olmayanlar.
  const operators = [...new Set([...DOMESTIC_OPERATORS, ...all.map((p) => p.operator)])];
  const filtered = all.filter((p) => (op === "all" || p.operator === op) && (cat === "all" || categoryOf(p) === cat));
  const pkg = all.find((p) => p.id === pkgId) ?? null;
  const ok = !!pkg && phoneValid("tr", phone, null);

  return (
    <>
      <PageHeader title={t("dom.title")} subtitle={t("dom.subtitle")} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card bodyClass="p-4 sm:p-5 space-y-4">
          <div>
            <p id="op-label" className="mb-2 text-[13px] font-medium text-fg-muted">{t("dom.operators")}</p>
            <div role="group" aria-labelledby="op-label" className="flex flex-wrap gap-2">
              <Chip active={op === "all"} onClick={() => setOp("all")}>{t("common.all")}</Chip>
              {operators.map((o) => (
                <Chip key={o} active={op === o} onClick={() => setOp(o)}>
                  {o}
                </Chip>
              ))}
            </div>
          </div>
          <div>
            <p id="cat-label" className="mb-2 text-[13px] font-medium text-fg-muted">{t("dom.categories")}</p>
            <div role="group" aria-labelledby="cat-label" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
              {CATEGORIES.map((c) => (
                <Chip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>
                  {t(c.label)}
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
              <Empty text={t("dom.emptyCat")} />
            ) : (
              <PackageList name="dom-pkg" legend={t("quick.package")} packages={filtered} value={pkgId} onChange={setPkgId} showOperator={op === "all"} />
            )}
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
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{pkg.title}</p>
                      <p className="text-xs text-fg-subtle">{pkg.operator}</p>
                    </div>
                    <span className="num text-base font-semibold">{money(pkg.price, lang)}</span>
                  </div>
                ) : (
                  <p className="text-[13px] text-fg-muted">{t("dom.pickPackage")}</p>
                )}
              </div>
              <PhoneInput id="dom-phone" mode="tr" value={phone} onChange={setPhone} touched={touched} onBlur={() => setTouched(true)} />
              <Button type="submit" variant="primary" className="w-full" disabled={!ok}>
                {t("quick.continue")}
              </Button>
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
