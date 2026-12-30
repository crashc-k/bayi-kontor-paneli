"use client";

import { useMemo, useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { Flag } from "@/components/ui/Flag";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, cx, ErrorState, Field, inputCls, Loading } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { countryName, dialCode } from "@/lib/countries";
import { money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { PhoneInput, phoneNormalized, phoneValid } from "./PhoneInput";
import { TopupDialog } from "./TopupDialog";

// Genel bakıştaki hızlı yükleme: tür → (ülke) → operatör → numara → paket → onay modalı → sonuç.
export function QuickTopup() {
  const { t, lang } = usePrefs();
  const pk = useAsync(() => api.packages({}), []);
  const [scope, setScope] = useState<"domestic" | "international">("domestic");
  const [country, setCountry] = useState("");
  const [operator, setOperator] = useState("");
  const [phone, setPhone] = useState("");
  const [touched, setTouched] = useState(false);
  const [pkgId, setPkgId] = useState("");
  const [open, setOpen] = useState(false);

  const all = useMemo(() => pk.data?.packages ?? [], [pk.data]);
  const inScope = all.filter((p) => p.type === scope);
  const countries = [...new Set(inScope.map((p) => p.countryCode))];
  const effCountry = scope === "domestic" ? "TR" : country;
  const operators = [...new Set(inScope.filter((p) => p.countryCode === effCountry).map((p) => p.operator))];
  const pkgs = inScope.filter((p) => p.countryCode === effCountry && p.operator === operator);
  const pkg = pkgs.find((p) => p.id === pkgId) ?? null;
  const mode = scope === "domestic" ? "tr" : "intl";
  const dial = scope === "domestic" ? "90" : dialCode(effCountry);
  const okPhone = phoneValid(mode, phone, scope === "domestic" ? null : dial);
  const ready = !!pkg && okPhone;

  const changeScope = (s: "domestic" | "international") => {
    setScope(s);
    setCountry("");
    setOperator("");
    setPkgId("");
    setPhone("");
    setTouched(false);
  };

  const reset = () => {
    setPhone("");
    setTouched(false);
    setPkgId("");
  };

  return (
    <Card title={t("quick.title")} id="quick">
      {pk.loading ? (
        <Loading rows={5} />
      ) : pk.error ? (
        <ErrorState error={pk.error} onRetry={pk.reload} />
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setTouched(true);
            if (ready) setOpen(true);
          }}
        >
          <div role="radiogroup" aria-label={t("quick.scope")} className="grid grid-cols-2 rounded-lg border border-line bg-surface-2 p-1">
            {(["domestic", "international"] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={scope === s}
                onClick={() => changeScope(s)}
                className={cx("inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-[13px] font-medium", scope === s ? "bg-surface text-fg shadow-[0_0_0_1px_var(--line)]" : "text-fg-muted hover:text-fg")}
              >
                {s === "domestic" ? <Flag code="TR" /> : <Icon name="globe" className="size-4" />}
                {t(s === "domestic" ? "quick.domestic" : "quick.international")}
              </button>
            ))}
          </div>

          {scope === "international" && (
            <Field id="q-country" label={t("quick.country")}>
              <select
                id="q-country"
                className={inputCls}
                value={country}
                onChange={(e) => {
                  setCountry(e.target.value);
                  setOperator("");
                  setPkgId("");
                  const d = dialCode(e.target.value);
                  setPhone(d ? `+${d}` : "");
                  setTouched(false);
                }}
              >
                <option value="">{t("quick.selectCountry")}</option>
                {countries.map((c) => (
                  <option key={c} value={c}>
                    {countryName(c, lang)} (+{dialCode(c) ?? "?"})
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field id="q-operator" label={t("quick.operator")}>
            <select
              id="q-operator"
              className={inputCls}
              value={operator}
              disabled={!effCountry}
              onChange={(e) => {
                setOperator(e.target.value);
                setPkgId("");
              }}
            >
              <option value="">{t("quick.selectOperator")}</option>
              {operators.map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          </Field>

          <PhoneInput id="q-phone" mode={mode} dial={dial} value={phone} onChange={setPhone} touched={touched} onBlur={() => setTouched(true)} />

          <Field id="q-package" label={t("quick.package")} hint={operator && pkgs.length === 0 ? t("quick.noPackages") : undefined}>
            <select id="q-package" className={inputCls} value={pkgId} disabled={!operator || pkgs.length === 0} onChange={(e) => setPkgId(e.target.value)}>
              <option value="">{t("quick.selectPackage")}</option>
              {pkgs.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} · {money(p.price, lang)}
                </option>
              ))}
            </select>
          </Field>

          <Button type="submit" variant="primary" className="w-full" disabled={!ready}>
            <Icon name="check" className="size-4" />
            {t("quick.continue")}
            {pkg && <span className="num opacity-90">· {money(pkg.price, lang)}</span>}
          </Button>
        </form>
      )}
      <TopupDialog open={open} pkg={pkg} phone={phoneNormalized(mode, phone)} onClose={() => setOpen(false)} onFinished={reset} />
    </Card>
  );
}
