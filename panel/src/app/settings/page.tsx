"use client";

import { usePrefs, type ThemePref } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { Card, cx, inputCls, PageHeader } from "@/components/ui/primitives";
import type { Lang } from "@/i18n/dict";

// Sağlayıcı adları seed verisindeki provider_code değerleri. Alanlar salt okunur yer tutucu: hiçbir şey kaydedilmez.
const PROVIDERS = ["BEST_KONTOR", "ASIA_TELECOM"];

export default function SettingsPage() {
  const { t, lang, setLang, theme, setTheme } = usePrefs();

  const seg = <T extends string>(name: string, value: T, options: { v: T; label: string }[], onChange: (v: T) => void) => (
    <fieldset>
      <legend className="sr-only">{name}</legend>
      <div className="inline-grid auto-cols-fr grid-flow-col rounded-lg border border-line bg-surface-2 p-1">
        {options.map((o) => (
          <label
            key={o.v}
            className={cx(
              "cursor-pointer rounded-md px-4 py-1.5 text-center text-[13px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
              value === o.v ? "bg-surface text-fg shadow-[0_0_0_1px_var(--line)]" : "text-fg-muted hover:text-fg"
            )}
          >
            <input type="radio" name={name} value={o.v} checked={value === o.v} onChange={() => onChange(o.v)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <>
      <PageHeader title={t("set.title")} subtitle={t("set.subtitle")} />
      <div className="grid max-w-3xl gap-5">
        <Card title={t("set.language")} id="s-lang">
          {seg<Lang>(t("set.language"), lang, [
            { v: "tr", label: "Türkçe" },
            { v: "en", label: "English" },
          ], setLang)}
        </Card>

        <Card title={t("set.theme")} id="s-theme">
          {seg<ThemePref>(t("set.theme"), theme, [
            { v: "system", label: t("set.themeSystem") },
            { v: "light", label: t("set.themeLight") },
            { v: "dark", label: t("set.themeDark") },
          ], setTheme)}
        </Card>

        <Card
          title={t("set.providers")}
          id="s-prov"
          action={
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-fg-muted">
              <Icon name="lock" className="size-3.5" />
              {t("set.notSaved")}
            </span>
          }
        >
          <p className="mb-4 text-[13px] text-fg-muted">{t("set.providersDesc")}</p>
          <div className="space-y-4">
            {PROVIDERS.map((p) => (
              <div key={p} className="space-y-1.5">
                <label htmlFor={`k-${p}`} className="block text-[13px] font-medium">
                  {t("set.providerKey", { name: p })}
                </label>
                <input
                  id={`k-${p}`}
                  type="password"
                  readOnly
                  disabled
                  value=""
                  placeholder="••••••••••••••••"
                  autoComplete="off"
                  className={`${inputCls} font-mono disabled:cursor-not-allowed disabled:bg-surface-2`}
                />
              </div>
            ))}
          </div>
        </Card>

        <Card
          title={
            <span className="flex items-center gap-2">
              {t("set.subDealers")}
              <span className="rounded-full bg-warn-soft px-2 py-0.5 text-xs font-medium text-warn">{t("common.soon")}</span>
            </span>
          }
          id="s-sub"
        >
          <p className="flex items-center gap-2 text-[13px] text-fg-muted">
            <Icon name="users" className="size-4" />
            {t("set.subDealersDesc")}
          </p>
        </Card>
      </div>
    </>
  );
}
