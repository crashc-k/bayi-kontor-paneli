"use client";

import { useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { DownloadLink } from "@/components/native/DownloadLink";
import { usePrefs } from "@/components/providers/Prefs";
import { useSummary } from "@/components/providers/Summary";
import { Icon } from "@/components/ui/Icon";
import { Card, Empty, ErrorState, Field, inputCls, Loading, PageHeader } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";
import { useStored } from "@/lib/useStored";

const dayStart = (d: string) => (d ? `${d}T00:00:00+03:00` : undefined);
const nextDayStart = (d: string) => {
  if (!d) return undefined;
  const [y, m, day] = d.split("-").map(Number);
  return `${new Date(Date.UTC(y, m - 1, day + 1)).toISOString().slice(0, 10)}T00:00:00+03:00`;
};

export default function ReportsPage() {
  const { user } = useAuth();
  const { lang } = usePrefs();
  const summary = useSummary();
  const isAdmin = user?.role === "ADMIN";
  const isViewer = user?.role === "VIEWER";
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [thresholdRaw, setThresholdRaw] = useStored("local", "lowBalanceThreshold", "500");

  const range = { from: dayStart(from), to: nextDayStart(to) };
  const rep = useAsync(() => api.profitReport(range), [from, to]);

  const threshold = Math.max(0, Number(thresholdRaw) || 0);
  const currentBal = summary.data ? Number(summary.data.balance) : null;
  const isLow = !isViewer && currentBal !== null && threshold > 0 && currentBal < threshold;

  return (
    <>
      <PageHeader
        title={isAdmin ? "Raporlar & Kârlılık" : "Satış Raporu"}
        subtitle={isAdmin ? "Operatör, kategori ve bayi bazlı net kâr analizi + e-Fatura taslağı" : "Satış adedi, satış hacmi ve günlük özet"}
      />

      {isLow && (
        <div role="alert" className="mb-5 flex items-center gap-3 rounded-lg border border-warn/50 bg-warn-soft px-4 py-3 text-sm text-fg">
          <Icon name="alert" className="size-5 text-warn" />
          <span>
            <strong>Düşük bakiye uyarısı:</strong> Güncel bakiyeniz ({money(currentBal, lang)}), belirlediğiniz eşik değerin ({money(threshold, lang)}) altında.
          </span>
        </div>
      )}

      <Card className="mb-5" bodyClass="p-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Field id="rep-from" label="Başlangıç">
              <input id="rep-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
            </Field>
          </div>
          <div className="w-40">
            <Field id="rep-to" label="Bitiş">
              <input id="rep-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={inputCls} />
            </Field>
          </div>
        </div>
        {!isViewer && (
          <div className="w-48">
            <Field id="rep-thresh" label="Düşük bakiye eşiği (₺)">
              <input
                id="rep-thresh"
                inputMode="decimal"
                value={thresholdRaw}
                onChange={(e) => setThresholdRaw(e.target.value.replace(/[^\d.]/g, ""))}
                className={`${inputCls} num`}
              />
            </Field>
          </div>
        )}
      </Card>

      {rep.loading && !rep.data ? (
        <Card><Loading rows={6} /></Card>
      ) : rep.error ? (
        <Card><ErrorState error={rep.error} onRetry={rep.reload} /></Card>
      ) : rep.data ? (
        <div className="space-y-5">
          <div className={`grid grid-cols-2 gap-3 ${isAdmin ? "lg:grid-cols-4" : ""}`}>
            <KpiCard label="Toplam Satış" value={money(rep.data.summary.grossSales, lang)} sub={`${rep.data.summary.txCount} başarılı işlem`} />
            {isAdmin && <KpiCard label="Toplam Maliyet" value={money(rep.data.summary.totalCost ?? "0", lang)} />}
            {isAdmin && <KpiCard label="Net Kâr" value={money(rep.data.summary.netProfit ?? "0", lang)} sub={`Marj: %${rep.data.summary.marginPct}`} accent />}
            <KpiCard
              label="Bugünkü Özet"
              value={money(rep.data.summary.todaySales, lang)}
              sub={`${rep.data.summary.todayCount} işlem${isAdmin ? ` · Kâr: ${money(rep.data.summary.todayProfit ?? "0", lang)}` : ""}`}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Card title={isAdmin ? "Operatör & Ülke Bazlı Kârlılık" : "Operatör & Ülke Bazlı Satış"} id="rep-op" bodyClass="p-0">
              {rep.data.byOperator.length === 0 ? (
                <Empty text="Bu aralıkta başarılı işlem yok." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px]">
                    <thead>
                      <tr className="border-b border-line bg-surface-2 text-left text-xs text-fg-muted">
                        <th className="px-3 py-2">Operatör</th>
                        <th className="px-3 py-2 text-right">Adet</th>
                        <th className="px-3 py-2 text-right">Satış</th>
                        {isAdmin && <th className="px-3 py-2 text-right">Net Kâr</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {rep.data.byOperator.map((o) => (
                        <tr key={`${o.country}-${o.operator}`} className="border-b border-line last:border-0">
                          <td className="px-3 py-2 font-medium">{o.operator} <span className="text-xs text-fg-subtle">({o.country})</span></td>
                          <td className="num px-3 py-2 text-right">{o.tx_count}</td>
                          <td className="num px-3 py-2 text-right">{money(o.gross_sales, lang)}</td>
                          {isAdmin && <td className="num px-3 py-2 text-right font-semibold text-ok">{money(o.net_profit ?? "0", lang)}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card title={isAdmin ? "Kategori Bazlı Kârlılık" : "Kategori Bazlı Satış"} id="rep-cat" bodyClass="p-0">
              {rep.data.byCategory.length === 0 ? (
                <Empty text="Bu aralıkta başarılı işlem yok." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px]">
                    <thead>
                      <tr className="border-b border-line bg-surface-2 text-left text-xs text-fg-muted">
                        <th className="px-3 py-2">Kategori</th>
                        <th className="px-3 py-2 text-right">Adet</th>
                        <th className="px-3 py-2 text-right">Satış</th>
                        {isAdmin && <th className="px-3 py-2 text-right">Net Kâr</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {rep.data.byCategory.map((c) => (
                        <tr key={c.category} className="border-b border-line last:border-0">
                          <td className="px-3 py-2 font-mono font-medium">{c.category}</td>
                          <td className="num px-3 py-2 text-right">{c.tx_count}</td>
                          <td className="num px-3 py-2 text-right">{money(c.gross_sales, lang)}</td>
                          {isAdmin && <td className="num px-3 py-2 text-right font-semibold text-ok">{money(c.net_profit ?? "0", lang)}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          {isAdmin && (
            <Card title="Bayi Bazlı Kârlılık" id="rep-dealers" bodyClass="p-0">
              {rep.data.byDealer.length === 0 ? (
                <Empty text="Bu aralıkta bayi satışı yok." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px]">
                    <thead>
                      <tr className="border-b border-line bg-surface-2 text-left text-xs text-fg-muted">
                        <th className="px-3 py-2">Bayi</th>
                        <th className="px-3 py-2 text-right">Adet</th>
                        <th className="px-3 py-2 text-right">Satış</th>
                        <th className="px-3 py-2 text-right">Maliyet</th>
                        <th className="px-3 py-2 text-right">Net Kâr</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rep.data.byDealer.map((d) => (
                        <tr key={d.email} className="border-b border-line last:border-0">
                          <td className="px-3 py-2">
                            <span className="font-medium">{d.full_name}</span>
                            <span className="ml-2 font-mono text-xs text-fg-subtle">{d.email}</span>
                          </td>
                          <td className="num px-3 py-2 text-right">{d.tx_count}</td>
                          <td className="num px-3 py-2 text-right">{money(d.gross_sales, lang)}</td>
                          <td className="num px-3 py-2 text-right text-fg-muted">{money(d.total_cost, lang)}</td>
                          <td className="num px-3 py-2 text-right font-semibold text-ok">{money(d.net_profit, lang)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {isAdmin && (
            <Card title="Hafif e-Fatura / e-Arşiv Taslağı" id="rep-invoice">
              <p className="mb-3 text-[13px] text-fg-muted">
                Seçili tarih aralığındaki başarılı satışları vergi türüne göre (Özel Matrah, KDV %20, Yurt Dışı) hazır taslak olarak anlık üretip indirir. Sunucuda önceden dosya tutulmaz.
              </p>
              <div className="flex flex-wrap gap-2">
                <DownloadLink
                  href={api.invoiceDraftUrl({ ...range, format: "csv" })}
                  fallbackName="efatura-taslak.csv"
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-3.5 text-[13px] font-medium text-accent-fg hover:bg-accent-hover"
                >
                  <Icon name="download" className="size-4" />
                  e-Fatura Taslak (CSV)
                </DownloadLink>
                <DownloadLink
                  href={api.invoiceDraftUrl({ ...range, format: "json" })}
                  fallbackName="efatura-taslak.json"
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-fg hover:bg-surface-2"
                >
                  <Icon name="download" className="size-4" />
                  e-Fatura Taslak (JSON)
                </DownloadLink>
              </div>
            </Card>
          )}
        </div>
      ) : null}
    </>
  );
}

function KpiCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className={`rounded-lg border bg-surface p-4 ${accent ? "border-accent/50" : "border-line"}`}>
      <p className="text-[13px] font-medium text-fg-muted">{label}</p>
      <p className={`num mt-1.5 truncate text-xl font-semibold ${accent ? "text-ok" : ""}`}>{value}</p>
      {sub && <p className="mt-1 text-xs text-fg-subtle">{sub}</p>}
    </div>
  );
}
