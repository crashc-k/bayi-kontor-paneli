"use client";

import { useMemo, useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { PackageList } from "@/components/topup/PackageList";
import { PhoneInput, phoneNormalized, phoneValid } from "@/components/topup/PhoneInput";
import { TopupDialog } from "@/components/topup/TopupDialog";
import { Flag } from "@/components/ui/Flag";
import { Icon } from "@/components/ui/Icon";
import { BrandMark, CategoryBadge } from "@/components/ui/Visuals";
import { Button, Card, Chip, cx, Empty, ErrorState, inputCls, Loading, PageHeader } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { countryName, dialCode } from "@/lib/countries";
import { money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

export default function InternationalPage() {
  const { t, lang } = usePrefs();
  const pk = useAsync(() => api.packages({ type: "international" }), []);
  const [q, setQ] = useState("");
  const [country, setCountry] = useState<string | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const [pkgId, setPkgId] = useState<string | null>(null);
  const [phone, setPhone] = useState("");
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);

  const all = useMemo(() => pk.data?.packages ?? [], [pk.data]);
  const countries = useMemo(() => {
    const codes = [...new Set(all.map((p) => p.countryCode))];
    return codes
      .map((c) => ({ code: c, name: countryName(c, lang), dial: dialCode(c), n: all.filter((p) => p.countryCode === c).length }))
      .sort((a, b) => a.name.localeCompare(b.name, lang === "en" ? "en" : "tr"));
  }, [all, lang]);

  const loc = lang === "en" ? "en-US" : "tr-TR";
  const needle = q.trim().toLocaleLowerCase(loc).replace(/^\+/, "");
  const shown = countries.filter(
    (c) => !needle || c.name.toLocaleLowerCase(loc).includes(needle) || c.code.toLowerCase() === needle || (c.dial ?? "").startsWith(needle)
  );

  const dial = country ? dialCode(country) : null;
  const operators = [...new Set(all.filter((p) => p.countryCode === country).map((p) => p.operator))];
  const pkgs = all.filter((p) => p.countryCode === country && (!op || p.operator === op));
  const pkg = pkgs.find((p) => p.id === pkgId) ?? null;
  const ok = !!pkg && phoneValid("intl", phone, dial);

  const pickCountry = (c: string) => {
    setCountry(c);
    setOp(null);
    setPkgId(null);
    const d = dialCode(c);
    setPhone(d ? `+${d}` : "+");
    setTouched(false);
  };

  return (
    <>
      <PageHeader title={t("intl.title")} subtitle={t("intl.subtitle")} />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[280px_minmax(0,1fr)]">
        <Card bodyClass="p-3">
          <label htmlFor="country-search" className="sr-only">{t("intl.searchCountry")}</label>
          <div className="relative mb-2">
            <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
            <input
              id="country-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t("intl.searchPlaceholder")}
              className={`${inputCls} pl-9`}
              aria-controls="country-list"
            />
          </div>
          {pk.loading ? (
            <Loading rows={5} />
          ) : pk.error ? (
            <ErrorState error={pk.error} onRetry={pk.reload} />
          ) : shown.length === 0 ? (
            <Empty text={t("intl.noCountry")} icon="globe" />
          ) : (
            <ul id="country-list" aria-label={t("intl.countries")} className="max-h-[60vh] space-y-0.5 overflow-y-auto md:max-h-[520px]">
              {shown.map((c) => (
                <li key={c.code}>
                  <button
                    type="button"
                    onClick={() => pickCountry(c.code)}
                    aria-pressed={country === c.code}
                    className={cx(
                      "flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-sm",
                      country === c.code ? "bg-accent-soft text-accent" : "hover:bg-surface-2"
                    )}
                  >
                    <Flag code={c.code} />
                    <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                    <span className="num text-xs text-fg-subtle">+{c.dial ?? "?"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="min-w-0">
          {!country ? (
            <Card>
              <Empty text={t("intl.pickCountry")} icon="globe" />
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
              <Card title={t("intl.packages", { country: countryName(country, lang) })} id="intl-pkgs" bodyClass="p-4 sm:p-5 space-y-4">
                <div>
                  <p id="intl-op" className="mb-2 text-[13px] font-medium text-fg-muted">{t("intl.operators")}</p>
                  <div role="group" aria-labelledby="intl-op" className="flex flex-wrap gap-2">
                    <Chip active={op === null} onClick={() => setOp(null)}>
                      <CategoryBadge category="all" size="xs" />
                      {t("common.all")}
                    </Chip>
                    {operators.map((o) => (
                      <Chip key={o} active={op === o} onClick={() => setOp(o)}>
                        <BrandMark name={o} size="xs" />
                        {o}
                      </Chip>
                    ))}
                  </div>
                </div>
                {pkgs.length === 0 ? (
                  <Empty text={t("quick.noPackages")} />
                ) : (
                  <PackageList name="intl-pkg" legend={t("quick.package")} packages={pkgs} value={pkgId} onChange={setPkgId} showOperator columns="grid-cols-1" />
                )}
                <p className="text-xs text-fg-subtle">{t("intl.priceNote")}</p>
              </Card>
              <div className="xl:sticky xl:top-20 xl:self-start">
                <Card title={t("dom.form")} id="intl-form">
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
                        <div className="flex items-center justify-between gap-2.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <Flag code={pkg.countryCode} />
                            <BrandMark name={pkg.operator} size="sm" />
                            <div className="min-w-0">
                              <p className="line-clamp-2 text-sm font-medium leading-snug">{pkg.title}</p>
                              <p className="text-xs text-fg-subtle">{pkg.operator}</p>
                            </div>
                          </div>
                          <span className="num shrink-0 text-base font-semibold">{money(pkg.price, lang)}</span>
                        </div>
                      ) : (
                        <p className="flex items-center gap-2 text-[13px] text-fg-muted">
                          <CategoryBadge category="data" size="sm" />
                          {t("dom.pickPackage")}
                        </p>
                      )}
                    </div>
                    <PhoneInput id="intl-phone" mode="intl" dial={dial} value={phone} onChange={setPhone} touched={touched} onBlur={() => setTouched(true)} />
                    <Button type="submit" variant="primary" className="w-full" disabled={!ok}>
                      <Icon name="check" className="size-4" />
                      {t("quick.continue")}
                    </Button>
                  </form>
                </Card>
              </div>
            </div>
          )}
        </div>
      </div>
      <TopupDialog
        open={open}
        pkg={pkg}
        phone={phoneNormalized("intl", phone)}
        onClose={() => setOpen(false)}
        onFinished={() => {
          setPkgId(null);
          setPhone(dial ? `+${dial}` : "+");
          setTouched(false);
        }}
      />
    </>
  );
}
