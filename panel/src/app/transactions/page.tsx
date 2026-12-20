"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { useSummary } from "@/components/providers/Summary";
import { TxDrawer } from "@/components/transactions/TxDrawer";
import { TxTable } from "@/components/transactions/TxTable";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, Chip, Empty, ErrorState, Field, inputCls, Loading, PageHeader } from "@/components/ui/primitives";
import { api, type Tx } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";

type StatusFilter = "all" | "SUCCESS" | "PROCESSING" | "REFUND" | "FAILED";
const PAGE = 25;

// Süzgeç çipi -> API sorgusu. "İade edildi" = FAILED + REFUND ledger kaydı (ayrı CANCELLED durumu yok).
function statusQuery(s: StatusFilter): { status?: string; refunded?: boolean } {
  if (s === "SUCCESS") return { status: "SUCCESS" };
  if (s === "PROCESSING") return { status: "PENDING,UNKNOWN_PENDING" };
  if (s === "REFUND") return { status: "FAILED", refunded: true };
  if (s === "FAILED") return { status: "FAILED" };
  return {};
}

// Tarih süzgeci İstanbul gününe göre: from = gün başı, to = ertesi gün başı (API üst sınırı hariç tutar).
const dayStart = (d: string) => (d ? `${d}T00:00:00+03:00` : undefined);
const nextDayStart = (d: string) => {
  if (!d) return undefined;
  const [y, m, day] = d.split("-").map(Number);
  const n = new Date(Date.UTC(y, m - 1, day + 1));
  return `${n.toISOString().slice(0, 10)}T00:00:00+03:00`;
};

export default function TransactionsPage() {
  return (
    <Suspense fallback={<Loading rows={8} />}>
      <TransactionsInner />
    </Suspense>
  );
}

function TransactionsInner() {
  const { t } = usePrefs();
  const sp = useSearchParams();
  const router = useRouter();
  const summary = useSummary();

  const initStatus = sp.get("status");
  const [status, setStatus] = useState<StatusFilter>(
    initStatus === "SUCCESS" || initStatus === "PROCESSING" || initStatus === "REFUND" || initStatus === "FAILED" ? initStatus : "all"
  );
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [phoneInput, setPhoneInput] = useState(sp.get("phone") ?? "");
  const [phone, setPhone] = useState(sp.get("phone") ?? "");
  const [operator, setOperator] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<Tx | null>(null);
  const openId = sp.get("id");

  // Üst çubuktan yeni arama gelirse alanı güncelle (render sırasında türetilir; efekt içinde setState yok).
  const urlPhone = sp.get("phone") ?? "";
  const [seenUrlPhone, setSeenUrlPhone] = useState(urlPhone);
  if (seenUrlPhone !== urlPhone) {
    setSeenUrlPhone(urlPhone);
    setPhoneInput(urlPhone);
    setPhone(urlPhone);
    setOffset(0);
  }

  const ops = useAsync(() => api.packages({}), []);
  const operators = useMemo(() => [...new Set((ops.data?.packages ?? []).map((p) => p.operator))].sort(), [ops.data]);

  const base = { from: dayStart(from), to: nextDayStart(to), phone: phone || undefined, operator: operator || undefined, ...statusQuery(status) };

  const list = useAsync(async () => {
    const r = await api.transactions({ ...base, limit: PAGE, offset });
    return { transactions: r.transactions, hasMore: r.hasMore };
  }, [status, from, to, phone, operator, offset, summary.data]);

  const rows = list.data?.transactions ?? [];

  // ?id= ile gelinirse (sonuç ekranı / son işlemler) ilgili işlemi çekmecede aç.
  const [idHandled, setIdHandled] = useState<string | null>(null);
  useEffect(() => {
    if (!openId || idHandled === openId) return;
    let alive = true;
    api.transaction(openId).then(
      (r) => {
        if (!alive) return;
        setSelected(r.transaction);
        setIdHandled(openId);
      },
      () => alive && setIdHandled(openId)
    );
    return () => {
      alive = false;
    };
  }, [openId, idHandled]);

  const closeDrawer = useCallback(() => {
    setSelected(null);
    if (openId) router.replace("/transactions");
  }, [openId, router]);

  const reset = (fn: () => void) => {
    fn();
    setOffset(0);
  };

  const csvUrl = api.transactionsCsvUrl(base);

  const chips: { id: StatusFilter; label: string }[] = [
    { id: "all", label: t("common.all") },
    { id: "SUCCESS", label: t("tx.filter.SUCCESS") },
    { id: "PROCESSING", label: t("tx.filter.PROCESSING") },
    { id: "REFUND", label: t("tx.filter.REFUND") },
    { id: "FAILED", label: t("tx.filter.FAILED") },
  ];

  return (
    <>
      <PageHeader
        title={t("tx.title")}
        subtitle={t("tx.subtitle")}
        action={
          <a href={csvUrl} download className="inline-flex h-10 items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 text-sm font-medium hover:bg-surface-2">
            <Icon name="download" />
            {t("tx.csv")}
          </a>
        }
      />

      <Card className="mb-5" bodyClass="p-4 sm:p-5 space-y-4">
        <div>
          <p id="st-label" className="mb-2 text-[13px] font-medium text-fg-muted">{t("tx.filter.status")}</p>
          <div role="group" aria-labelledby="st-label" className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <Chip
                key={c.id}
                active={status === c.id}
                onClick={() => reset(() => setStatus(c.id))}
              >
                {c.label}
              </Chip>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="f-from" label={t("tx.from")}>
            <input id="f-from" type="date" value={from} max={to || undefined} onChange={(e) => reset(() => setFrom(e.target.value))} className={inputCls} />
          </Field>
          <Field id="f-to" label={t("tx.to")}>
            <input id="f-to" type="date" value={to} min={from || undefined} onChange={(e) => reset(() => setTo(e.target.value))} className={inputCls} />
          </Field>
          <Field id="f-op" label={t("tx.operator")}>
            <select id="f-op" value={operator} onChange={(e) => reset(() => setOperator(e.target.value))} className={inputCls}>
              <option value="">{t("common.all")}</option>
              {operators.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
          </Field>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              reset(() => setPhone(phoneInput.replace(/[^\d+]/g, "")));
            }}
          >
            <Field id="f-phone" label={t("tx.phone")}>
              <div className="flex gap-2">
                <input
                  id="f-phone"
                  type="search"
                  inputMode="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={t("tx.phonePlaceholder")}
                  className={inputCls}
                />
                <Button type="submit" aria-label={t("common.search")} className="px-3">
                  <Icon name="search" />
                </Button>
              </div>
            </Field>
          </form>
        </div>
      </Card>

      <Card bodyClass="">
        {list.loading && !list.data ? (
          <div className="p-5"><Loading rows={8} /></div>
        ) : list.error ? (
          <ErrorState error={list.error} onRetry={list.reload} />
        ) : rows.length === 0 ? (
          <Empty text={t("tx.empty")} />
        ) : (
          <div aria-busy={list.loading}>
            <TxTable rows={rows} onOpen={setSelected} caption={t("tx.title")} />
          </div>
        )}
        {(offset > 0 || list.data?.hasMore) && (
          <nav aria-label={t("common.page", { n: offset / PAGE + 1 })} className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
            <Button size="sm" disabled={offset === 0 || list.loading} onClick={() => setOffset((o) => Math.max(0, o - PAGE))}>
              <Icon name="chevronLeft" />
              {t("common.prev")}
            </Button>
            <span className="num text-[13px] text-fg-muted">{t("common.page", { n: offset / PAGE + 1 })}</span>
            <Button size="sm" disabled={!list.data?.hasMore || list.loading} onClick={() => setOffset((o) => o + PAGE)}>
              {t("common.next")}
              <Icon name="chevronRight" />
            </Button>
          </nav>
        )}
      </Card>

      <TxDrawer tx={selected} onClose={closeDrawer} />
    </>
  );
}
