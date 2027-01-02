"use client";

import { useState } from "react";
import { DownloadLink } from "@/components/native/DownloadLink";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs, type ThemePref } from "@/components/providers/Prefs";
import { DealerApplicationsCard } from "@/components/settings/DealerApplicationsCard";
import { PasswordAndUsersCards } from "@/components/settings/PasswordAndUsersCards";
import { SecurityAndFxCards } from "@/components/settings/SecurityAndFxCards";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, cx, ErrorState, Field, inputCls, Loading, PageHeader } from "@/components/ui/primitives";
import { LANG_META, LANGS, type Lang } from "@/i18n/dict";
import { api, ApiFailure, type TaxType } from "@/lib/api";
import { money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

// Sağlayıcı adları (canlı durum GET /api/admin/providers üzerinden çekilir; anahtarlar sunucuda ortam değişkeninde tutulur).
const PROVIDERS = ["BEST_KONTOR", "ASIA_TELECOM", "RELOADLY"];

// İstanbul gününe göre: from = gün başı, to = ertesi gün başı (API üst sınırı hariç tutar).
const dayStart = (d: string) => (d ? `${d}T00:00:00+03:00` : undefined);
const nextDayStart = (d: string) => {
  if (!d) return undefined;
  const [y, m, day] = d.split("-").map(Number);
  const n = new Date(Date.UTC(y, m - 1, day + 1));
  return `${n.toISOString().slice(0, 10)}T00:00:00+03:00`;
};

const TAX_LABEL_KEY: Record<TaxType, "acc.tax.OZEL_MATRAH" | "acc.tax.KDV_20" | "acc.tax.YURTDISI"> = {
  OZEL_MATRAH: "acc.tax.OZEL_MATRAH",
  KDV_20: "acc.tax.KDV_20",
  YURTDISI: "acc.tax.YURTDISI",
};

export default function SettingsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const { t, lang, setLang, theme, setTheme } = usePrefs();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const range = { from: dayStart(from), to: nextDayStart(to) };
  const acc = useAsync(() => (isAdmin ? api.accounting(range) : Promise.resolve(null)), [isAdmin, from, to]);
  const accDisabled = !isAdmin || (acc.error instanceof ApiFailure && acc.error.status === 403);
  const prov = useAsync(() => (isAdmin ? api.providers() : Promise.resolve(null)), [isAdmin]);
  const provDisabled = !isAdmin || (prov.error instanceof ApiFailure && prov.error.status === 403);
  const provMap = new Map((prov.data?.providers ?? []).map((x) => [x.code, x]));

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
          <fieldset>
            <legend className="sr-only">{t("set.language")}</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {LANGS.map((code) => (
                <label
                  key={code}
                  className={cx(
                    "cursor-pointer rounded-lg border px-3 py-2 text-center text-[13px] font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent",
                    lang === code
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-line bg-surface-2 text-fg-muted hover:text-fg"
                  )}
                >
                  <input
                    type="radio"
                    name={t("set.language")}
                    value={code}
                    checked={lang === code}
                    onChange={() => setLang(code as Lang)}
                    className="sr-only"
                  />
                  <span>{LANG_META[code].native}</span>
                </label>
              ))}
            </div>
          </fieldset>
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
              <Icon name={provDisabled ? "lock" : "check"} className="size-3.5" />
              {provDisabled ? t("acc.badgeAdmin") : t("set.provLive")}
            </span>
          }
        >
          <p className="mb-4 text-[13px] text-fg-muted">{t("set.providersDesc")}</p>
          {provDisabled ? (
            <p className="rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-[13px] text-fg-muted">
              {t("set.provDisabled")}
            </p>
          ) : (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {PROVIDERS.map((code) => {
                const st = provMap.get(code);
                const connected = st?.configured ?? false;
                return (
                  <li key={code} className="flex items-center justify-between gap-3 px-3.5 py-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-mono text-[13px] font-semibold">{code}</p>
                      <p className="text-xs text-fg-subtle">{st ? `Mod: ${st.mode}` : t("common.loading")}</p>
                    </div>
                    <span
                      className={cx(
                        "whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium",
                        connected ? "bg-ok-soft text-ok" : "bg-surface-2 text-fg-muted"
                      )}
                    >
                      {connected ? t("set.provConnected") : t("set.provNotConnected")}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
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

        <Card
          title={t("acc.title")}
          id="s-acc"
          action={
            <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-fg-muted">
              <Icon name={accDisabled ? "lock" : "check"} className="size-3.5" />
              {accDisabled ? t("acc.badgeAdmin") : t("acc.badge")}
            </span>
          }
        >
          <p className="mb-3 text-[13px] text-fg-muted">{t("acc.desc")}</p>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <div className="w-40">
              <Field id="acc-from" label={t("acc.from")}>
                <input id="acc-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
              </Field>
            </div>
            <div className="w-40">
              <Field id="acc-to" label={t("acc.to")}>
                <input id="acc-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} />
              </Field>
            </div>
            {(from || to) && (
              <Button
                variant="secondary"
                onClick={() => {
                  setFrom("");
                  setTo("");
                }}
              >
                {t("acc.clearDates")}
              </Button>
            )}
          </div>

          {accDisabled ? (
            <p className="rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-[13px] text-fg-muted">
              {t("acc.disabled")}
            </p>
          ) : acc.error ? (
            <ErrorState error={acc.error} onRetry={acc.reload} />
          ) : !acc.data ? (
            <Loading rows={4} />
          ) : (
            <div className="space-y-4">
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full min-w-[540px] border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-surface-2 text-left text-xs font-medium text-fg-muted">
                      <th className="px-3 py-2">{t("acc.col.taxType")}</th>
                      <th className="px-3 py-2 text-right">{t("acc.col.count")}</th>
                      <th className="px-3 py-2 text-right">{t("acc.col.sales")}</th>
                      <th className="px-3 py-2 text-right">{t("acc.col.cost")}</th>
                      <th className="px-3 py-2 text-right">{t("acc.col.margin")}</th>
                      <th className="px-3 py-2 text-right">{t("acc.col.vat")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {acc.data.byTaxType.map((b) => (
                      <tr key={b.taxType} className="hover:bg-surface-2/60">
                        <td className="px-3 py-2 font-medium">{t(TAX_LABEL_KEY[b.taxType])}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{b.txCount}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(b.grossSales, lang)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(b.totalCost, lang)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(b.grossMargin, lang)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{money(b.estimatedVat, lang)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-line bg-surface-2 font-semibold">
                      <td className="px-3 py-2">{t("acc.total")}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{acc.data.totals.txCount}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{money(acc.data.totals.grossSales, lang)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{money(acc.data.totals.totalCost, lang)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{money(acc.data.totals.grossMargin, lang)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{money(acc.data.totals.estimatedVat, lang)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-fg-muted">
                <span className="tabular-nums">
                  {t("acc.deposits", { count: acc.data.totals.depositCount, total: money(acc.data.totals.depositTotal, lang) })}
                </span>
                <span className="tabular-nums">
                  {t("acc.refunds", { count: acc.data.totals.refundedCount, total: money(acc.data.totals.refundedTotal, lang) })}
                </span>
                <span className="tabular-nums">
                  {t("acc.pending", { count: acc.data.totals.pendingCount, total: money(acc.data.totals.pendingTotal, lang) })}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <DownloadLink
                  href={api.accountingCsvUrl({ ...range, part: "sales" })}
                  fallbackName="muhasebe-satis.csv"
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-accent px-3 text-[13px] font-medium text-accent-fg transition-colors hover:bg-accent-hover"
                >
                  <Icon name="download" className="size-4" />
                  {t("acc.csvSales")}
                </DownloadLink>
                <DownloadLink
                  href={api.accountingCsvUrl({ ...range, part: "deposits" })}
                  fallbackName="muhasebe-yukleme.csv"
                  className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-line-strong bg-surface px-3 text-[13px] font-medium text-fg transition-colors hover:bg-surface-2"
                >
                  <Icon name="download" className="size-4" />
                  {t("acc.csvDeposits")}
                </DownloadLink>
              </div>

              <p className="text-xs text-fg-muted">{t("acc.disclaimer")}</p>
            </div>
          )}
        </Card>

        <DealerApplicationsCard enabled={isAdmin} />
        <PasswordAndUsersCards />
        <SecurityAndFxCards />
      </div>
    </>
  );
}
