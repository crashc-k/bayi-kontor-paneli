"use client";

import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { usePrefs } from "@/components/providers/Prefs";
import { Empty } from "@/components/ui/primitives";
import type { Dashboard } from "@/lib/api";
import { money, shortDay } from "@/lib/format";

// Okabe-Ito paleti (renk körü dostu): hacim mavi çubuk, adet turuncu çizgi + nokta (şekil farkı da var).
export function VolumeChart({ days }: { days: Dashboard["last7Days"] }) {
  const { t, lang } = usePrefs();
  const data = days.map((d) => ({ day: d.day, label: shortDay(d.day, lang), volume: Number(d.volume), count: d.count }));
  const total = data.reduce((s, d) => s + d.volume, 0);
  const count = data.reduce((s, d) => s + d.count, 0);
  if (data.length === 0 || count === 0) return <Empty text={t("chart.empty")} />;
  const peak = data.reduce((a, b) => (b.volume > a.volume ? b : a), data[0]);
  const summary = t("chart.summary", { total: money(total, lang), count, day: `${peak.label} (${money(peak.volume, lang)})` });
  const nf = new Intl.NumberFormat(lang === "en" ? "en-GB" : "tr-TR", { notation: "compact", maximumFractionDigits: 1 });

  return (
    <div>
      <p className="mb-3 text-[13px] text-fg-muted">{summary}</p>
      <div role="img" aria-label={summary} className="h-64 w-full text-xs">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="label"
              interval={0}
              tick={{ fill: "var(--fg-muted)", fontSize: 11 }}
              axisLine={{ stroke: "var(--line-strong)" }}
              tickLine={false}
            />
            <YAxis
              yAxisId="v"
              tickFormatter={(v: number) => `${nf.format(v)} ₺`}
              tick={{ fill: "var(--fg-muted)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={64}
            />
            <YAxis yAxisId="c" orientation="right" allowDecimals={false} tick={{ fill: "var(--fg-muted)", fontSize: 12 }} axisLine={false} tickLine={false} width={28} />
            <Tooltip
              cursor={{ fill: "var(--surface-2)" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const p = payload[0].payload as (typeof data)[number];
                const avg = p.count ? p.volume / p.count : 0;
                return (
                  <div className="rounded-lg border border-line bg-surface px-3 py-2 text-[13px] shadow-sm">
                    <p className="mb-1 font-semibold">{p.label}</p>
                    <p className="flex justify-between gap-6">
                      <span className="flex items-center gap-1.5 text-fg-muted">
                        <span className="inline-block size-2.5 rounded-sm" style={{ background: "var(--chart-1)" }} />
                        {t("chart.volume")}
                      </span>
                      <span className="num font-medium">{money(p.volume, lang)}</span>
                    </p>
                    <p className="flex justify-between gap-6">
                      <span className="flex items-center gap-1.5 text-fg-muted">
                        <span className="inline-block size-2.5 rounded-full" style={{ background: "var(--chart-2)" }} />
                        {t("chart.count")}
                      </span>
                      <span className="num font-medium">{p.count}</span>
                    </p>
                    {p.count > 0 && <p className="num mt-1 border-t border-line pt-1 text-right text-fg-subtle">Ø {money(avg, lang)}</p>}
                  </div>
                );
              }}
            />
            <Legend
              verticalAlign="top"
              align="right"
              height={28}
              iconSize={10}
              formatter={(v) => <span style={{ color: "var(--fg-muted)" }}>{v}</span>}
            />
            <Bar isAnimationActive={false} yAxisId="v" dataKey="volume" name={t("chart.volume")} fill="var(--chart-1)" radius={[3, 3, 0, 0]} maxBarSize={40} />
            <Line isAnimationActive={false} yAxisId="c" dataKey="count" name={t("chart.count")} stroke="var(--chart-2)" strokeWidth={2} dot={{ r: 3.5, fill: "var(--chart-2)" }} type="monotone" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>{t("chart.tableCaption")}</caption>
        <thead>
          <tr>
            <th scope="col">{t("chart.day")}</th>
            <th scope="col">{t("chart.volume")}</th>
            <th scope="col">{t("chart.count")}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <th scope="row">{d.label}</th>
              <td>{money(d.volume, lang)}</td>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
