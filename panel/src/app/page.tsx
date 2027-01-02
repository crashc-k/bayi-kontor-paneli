"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { VolumeChart } from "@/components/dashboard/VolumeChart";
import { PublicHome } from "@/components/public/PublicHome";
import { PublicShell } from "@/components/public/PublicShell";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { useSummary } from "@/components/providers/Summary";
import { QuickTopup } from "@/components/topup/QuickTopup";
import { TxTable } from "@/components/transactions/TxTable";
import { Flag } from "@/components/ui/Flag";
import { Icon, type IconName } from "@/components/ui/Icon";
import { CategoryBadge } from "@/components/ui/Visuals";
import { Card, Empty, ErrorState, Loading, PageHeader, Skeleton } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { money, percent } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

export default function HomePage() {
  const { user } = useAuth();
  if (!user) {
    return (
      <PublicShell>
        <PublicHome />
      </PublicShell>
    );
  }
  return <DashboardPage />;
}

function DashboardPage() {
  const { t, lang } = usePrefs();
  const s = useSummary();
  const router = useRouter();
  // Özet yenilendikçe (yükleme sonrası) son işlemler de yenilensin.
  const recent = useAsync(() => api.transactions({ limit: 8 }), [s.data]);
  const d = s.data;

  return (
    <>
      <PageHeader title={t("dash.title")} subtitle={t("dash.subtitle")} />

      {s.error && !d ? (
        <Card className="mb-5">
          <ErrorState error={s.error} onRetry={s.reload} />
        </Card>
      ) : (
        <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi icon="wallet" label={t("kpi.balance")} value={d ? money(d.balance, lang) : null} />
          <Kpi icon="arrowUp" label={t("kpi.todayVolume")} value={d ? money(d.todayVolume, lang) : null} hint={t("kpi.todayVolumeHint")} />
          <Kpi
            icon="clock"
            label={t("kpi.pending")}
            value={d ? String(d.pendingCount) : null}
            hint={t("kpi.pendingHint")}
            tone={d && d.pendingCount > 0 ? "warn" : undefined}
            href={d && d.pendingCount > 0 ? "/transactions?status=PROCESSING" : undefined}
          />
          <Kpi
            icon="check"
            label={t("kpi.successRate")}
            value={d ? (d.successRate === null ? t("kpi.noData") : percent(d.successRate, lang)) : null}
            hint={t("kpi.successRateHint")}
          />
        </div>
      )}

      <div className="mb-5 grid grid-cols-3 gap-2.5 sm:gap-3">
        <Link
          href="/domestic"
          className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-3 text-center transition-colors hover:border-accent hover:bg-accent-soft/40 sm:flex-row sm:items-center sm:gap-3 sm:p-3.5 sm:text-left"
        >
          <span className="relative shrink-0">
            <CategoryBadge category="tl" size="lg" />
            <span className="absolute -bottom-1 -right-1 rounded-sm bg-surface p-0.5 shadow-xs">
              <Flag code="TR" />
            </span>
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-semibold leading-tight sm:truncate sm:text-sm">{t("nav.domestic")}</span>
            <span className="hidden text-xs text-fg-muted sm:block">TL · GB · Dk · SMS</span>
          </span>
        </Link>
        <Link
          href="/international"
          className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-3 text-center transition-colors hover:border-accent hover:bg-accent-soft/40 sm:flex-row sm:items-center sm:gap-3 sm:p-3.5 sm:text-left"
        >
          <CategoryBadge category="data" size="lg" />
          <span className="min-w-0">
            <span className="block text-xs font-semibold leading-tight sm:truncate sm:text-sm">{t("nav.international")}</span>
            <span className="hidden items-center gap-1 pt-0.5 sm:flex">
              <Flag code="PK" />
              <Flag code="AF" />
              <Flag code="AZ" />
              <Flag code="DE" />
            </span>
          </span>
        </Link>
        <Link
          href="/digital"
          className="flex flex-col items-center gap-2 rounded-xl border border-line bg-surface p-3 text-center transition-colors hover:border-accent hover:bg-accent-soft/40 sm:flex-row sm:items-center sm:gap-3 sm:p-3.5 sm:text-left"
        >
          <CategoryBadge category="epin" size="lg" />
          <span className="min-w-0">
            <span className="block text-xs font-semibold leading-tight sm:truncate sm:text-sm">{t("nav.digital")}</span>
            <span className="hidden text-xs text-fg-muted sm:block">PUBG · TikTok · Imo</span>
          </span>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-5">
          <Card title={t("chart.title")} id="chart">
            {s.loading && !d ? <Skeleton className="h-64 w-full" /> : d ? <VolumeChart days={d.last7Days} /> : <ErrorState error={s.error} onRetry={s.reload} />}
          </Card>
          <Card
            title={t("recent.title")}
            id="recent"
            bodyClass=""
            action={
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    s.reload();
                    recent.reload();
                  }}
                  title={lang === "en" ? "Refresh" : "Yenile"}
                  aria-label={lang === "en" ? "Refresh" : "Yenile"}
                  className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg"
                >
                  <Icon name="refresh" className="size-3.5" />
                </button>
                <Link href="/transactions" className="text-[13px] font-medium text-accent hover:underline">
                  {t("recent.viewAll")}
                </Link>
              </div>
            }
          >
            {recent.loading && !recent.data ? (
              <div className="p-4"><Loading rows={5} /></div>
            ) : recent.error ? (
              <ErrorState error={recent.error} onRetry={recent.reload} />
            ) : recent.data && recent.data.transactions.length > 0 ? (
              <TxTable rows={recent.data.transactions} caption={t("recent.title")} compact onOpen={(tx) => router.push(`/transactions?id=${tx.id}`)} />
            ) : (
              <Empty text={t("recent.empty")} />
            )}
          </Card>
        </div>
        {/* Telefonda hızlı yükleme KPI'ların hemen altında; geniş ekranda sağ sütun */}
        <div className="order-first min-w-0 lg:order-none">
          <QuickTopup />
        </div>
      </div>
    </>
  );
}

function Kpi({
  icon,
  label,
  value,
  hint,
  tone,
  href,
}: {
  icon: IconName;
  label: string;
  value: string | null;
  hint?: string;
  tone?: "warn";
  href?: string;
}) {
  const inner = (
    <>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-fg-muted">{label}</span>
        <Icon name={icon} className={`size-4 ${tone === "warn" ? "text-warn" : "text-fg-subtle"}`} />
      </div>
      {value === null ? (
        <Skeleton className="mt-3 h-7 w-3/4" />
      ) : (
        <p className={`num mt-2 truncate text-xl font-semibold tracking-tight sm:text-[26px] ${tone === "warn" ? "text-warn" : ""}`}>{value}</p>
      )}
      {hint && <p className="mt-1 text-xs text-fg-subtle">{hint}</p>}
    </>
  );
  const cls = "block rounded-lg border border-line bg-surface p-4";
  return href ? (
    <Link href={href} className={`${cls} hover:border-line-strong`}>
      {inner}
    </Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}
