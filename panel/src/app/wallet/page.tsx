"use client";

import { useRef, useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { DownloadLink } from "@/components/native/DownloadLink";
import { usePrefs } from "@/components/providers/Prefs";
import { useSummary } from "@/components/providers/Summary";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, cx, Empty, errorText, ErrorState, Field, inputCls, Loading, PageHeader, Skeleton } from "@/components/ui/primitives";
import type { DictKey } from "@/i18n/dict";
import { api, ApiFailure, IS_DEV, newIdempotencyKey, type DepositRequest, type DepositResult } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

const dayStart = (d: string) => (d ? `${d}T00:00:00+03:00` : undefined);
const nextDayStart = (d: string) => {
  if (!d) return undefined;
  const [y, m, day] = d.split("-").map(Number);
  return `${new Date(Date.UTC(y, m - 1, day + 1)).toISOString().slice(0, 10)}T00:00:00+03:00`;
};

// "1.234,56" / "1234.56" / "1234,5" → "1234.56"; geçersizse null
function parseAmount(raw: string): string | null {
  let s = raw.replace(/\s|₺/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  if (!(n >= 1 && n <= 1_000_000)) return null;
  return n.toFixed(2);
}

export default function WalletPage() {
  const { t, lang } = usePrefs();
  const summary = useSummary();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const st = useAsync(async () => {
    const q = { from: dayStart(from), to: nextDayStart(to) };
    const r = await api.statement({ ...q, limit: 500 });
    // API eskiden yeniye sıralar: 500'den çok hareket varsa en yeni 500'ü al (yoksa yeniler kesilirdi).
    const total = r.totals.total_entries;
    return total > 500 ? api.statement({ ...q, limit: 500, offset: total - 500 }) : r;
  }, [from, to, summary.data]);
  const reqs = useAsync(() => api.depositRequests(), []);
  const [sent, setSent] = useState<DepositResult | null>(null);
  const entries = [...(st.data?.entries ?? [])].reverse(); // API eskiden yeniye; ekstrede en yeni üstte

  return (
    <>
      <PageHeader title={t("wal.title")} subtitle={t("wal.subtitle")} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("wal.current")} value={summary.data ? money(summary.data.balance, lang) : null} strong />
        <Stat label={t("wal.credit")} value={st.data ? money(st.data.totals.credit, lang) : null} />
        <Stat label={t("wal.debit")} value={st.data ? money(st.data.totals.debit, lang) : null} />
        <Stat label={t("wal.refund")} value={st.data ? money(st.data.totals.refund, lang) : null} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card
          title={t("wal.statement")}
          id="statement"
          bodyClass=""
          action={
            <div className="flex flex-wrap items-center justify-end gap-1.5 sm:flex-nowrap">
              <label htmlFor="w-from" className="sr-only">{t("tx.from")}</label>
              <input id="w-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className={`${inputCls} h-8 w-[8.25rem] px-2 text-xs`} />
              <span aria-hidden="true" className="text-fg-subtle">–</span>
              <label htmlFor="w-to" className="sr-only">{t("tx.to")}</label>
              <input id="w-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className={`${inputCls} h-8 w-[8.25rem] px-2 text-xs`} />
              <DownloadLink
                href={api.statementCsvUrl({ from: dayStart(from), to: nextDayStart(to) })}
                fallbackName="cuzdan-ekstresi.csv"
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-medium hover:bg-surface-2"
              >
                <Icon name="download" className="size-3.5" />
                {t("wal.downloadCsv")}
              </DownloadLink>
            </div>
          }
        >
          {st.loading && !st.data ? (
            <div className="p-5"><Loading rows={8} /></div>
          ) : st.error ? (
            <ErrorState error={st.error} onRetry={st.reload} />
          ) : entries.length === 0 ? (
            <Empty text={t("wal.empty")} icon="wallet" />
          ) : (
            <div className="overflow-x-auto" aria-busy={st.loading}>
              <table className="w-full text-[13px]">
                <caption className="sr-only">{t("wal.statement")}</caption>
                <thead>
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-fg-subtle">
                    <th scope="col" className="px-3 py-2 font-medium">{t("wal.col.date")}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{t("wal.col.type")}</th>
                    <th scope="col" className="px-3 py-2 font-medium">{t("wal.col.note")}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">{t("wal.col.amount")}</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">{t("wal.col.balance")}</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => {
                    const out = e.entry_type === "DEBIT";
                    return (
                      <tr key={e.id} className="border-b border-line last:border-0">
                        <td className="num whitespace-nowrap px-3 py-2 text-fg-muted">{dateTime(e.created_at, lang)}</td>
                        <td className="px-3 py-2">
                          <span className={cx("inline-flex items-center gap-1 whitespace-nowrap text-[12px] font-medium", out ? "text-fg" : e.entry_type === "REFUND" ? "text-info" : "text-ok")}>
                            <Icon name={out ? "arrowUp" : "arrowDown"} className="size-3.5" />
                            {t(`wal.type.${e.entry_type}` as DictKey)}
                          </span>
                        </td>
                        <td className="max-w-[140px] truncate px-3 py-2 text-fg-muted">
                          {e.note ?? (e.transaction_id ? <span className="font-mono text-xs">{e.transaction_id.slice(0, 8)}</span> : "—")}
                        </td>
                        <td className={cx("num whitespace-nowrap px-3 py-2 text-right font-medium", !out && "text-ok")}>
                          {out ? "−" : "+"}
                          {money(e.amount, lang)}
                        </td>
                        <td className="num whitespace-nowrap px-3 py-2 text-right text-fg-muted">{money(e.balance_after, lang)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <DepositForm sent={sent} setSent={setSent} onDone={reqs.reload} />
          <RequestsCard
            reqs={reqs}
            onApproved={(approvedId) => {
              if (sent && sent.request.id === approvedId) setSent(null);
              reqs.reload();
              summary.reload();
            }}
          />
        </div>
      </div>
    </>
  );
}

function Stat({ label, value, strong }: { label: string; value: string | null; strong?: boolean }) {
  return (
    <div className={cx("flex h-full flex-col justify-between rounded-lg border bg-surface p-4", strong ? "border-accent/50" : "border-line")}>
      <p className="text-[13px] font-medium text-fg-muted">{label}</p>
      {value === null ? <Skeleton className="mt-2 h-6 w-3/4" /> : <p className="num mt-1.5 truncate text-lg font-semibold sm:text-xl">{value}</p>}
    </div>
  );
}

function RequestsCard({
  reqs,
  onApproved,
}: {
  reqs: ReturnType<typeof useAsync<{ requests: DepositRequest[] }>>;
  onApproved: (approvedId: string) => void;
}) {
  const { user } = useAuth();
  const { t, lang } = usePrefs();
  const canApprove = user?.role === "ADMIN";
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const approve = async (id: string) => {
    if (busyId) return;
    setBusyId(id);
    setError(null);
    try {
      await api.approveDeposit(id);
    } catch (e) {
      setError(e);
    } finally {
      setBusyId(null);
      onApproved(id); // durum her durumda yeniden okunur (ikinci onay reddedilmiş olabilir)
    }
  };
  const reject = async (id: string) => {
    if (busyId) return;
    const note = window.prompt(t("wal.rejectPrompt"));
    if (note === null) return;
    setBusyId(id);
    setError(null);
    try {
      await api.rejectDeposit(id, note.trim() || undefined);
    } catch (e) {
      setError(e);
    } finally {
      setBusyId(null);
      onApproved(id);
    }
  };
  const list = reqs.data?.requests ?? [];
  return (
    <Card title={canApprove ? (lang === "en" ? "All transfer requests" : "Tüm havale talepleri") : t("wal.requests")} id="deposit-requests" bodyClass="p-0">
      {reqs.loading && !reqs.data ? (
        <div className="p-4"><Loading rows={3} /></div>
      ) : reqs.error ? (
        <ErrorState error={reqs.error} onRetry={reqs.reload} />
      ) : list.length === 0 ? (
        <Empty text={t("wal.reqEmpty")} />
      ) : (
        <ul className="divide-y divide-line">
          {list.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <div className="min-w-0">
                <p className="num font-semibold">{money(r.amount, lang)}</p>
                <p className="truncate font-mono text-xs text-fg-muted">{r.bankReference}</p>
                {r.userEmail && canApprove && <p className="truncate text-xs text-fg-subtle">{r.userEmail}</p>}
                <p className="num text-xs text-fg-subtle">{dateTime(r.createdAt, lang)}</p>
                {r.hasReceipt && (
                  <DownloadLink
                    href={api.receiptUrl(r.id)}
                    fallbackName="dekont"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                  >
                    <Icon name="download" className="size-3" />
                    {t("wal.viewReceipt")}
                  </DownloadLink>
                )}
                {r.decidedNote && <p className="mt-0.5 text-xs text-fg-muted">{r.decidedNote}</p>}
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span
                  className={cx(
                    "whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium",
                    r.status === "APPROVED" ? "bg-ok-soft text-ok" : r.status === "REJECTED" ? "bg-err-soft text-err" : "bg-warn-soft text-warn"
                  )}
                >
                  {t(`wal.status.${r.status}` as DictKey)}
                </span>
                {canApprove && r.status === "PENDING" && (
                  <div className="flex gap-1.5">
                    <Button size="sm" onClick={() => approve(r.id)} disabled={busyId !== null}>
                      {busyId === r.id ? t("wal.approving") : t("wal.approveDemo")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => reject(r.id)} disabled={busyId !== null}>
                      {t("wal.reject")}
                    </Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {canApprove && IS_DEV && <p className="border-t border-line px-4 py-2 text-xs text-fg-subtle">{t("wal.approveNote")}</p>}
      {error !== null && (
        <p role="alert" className="m-3 flex items-start gap-2 rounded-lg bg-err-soft p-3 text-[13px] text-err">
          <Icon name="alert" className="mt-0.5" />
          {errorText(t, error)}
        </p>
      )}
    </Card>
  );
}

function DepositForm({
  sent: ok,
  setSent: setOk,
  onDone,
}: {
  sent: DepositResult | null;
  setSent: (r: DepositResult | null) => void;
  onDone: () => void;
}) {
  const { user } = useAuth();
  const isViewer = user?.role === "VIEWER";
  const { t, lang } = usePrefs();
  const [amount, setAmount] = useState("");
  const [ref, setRef] = useState("");
  const [receiptData, setReceiptData] = useState<string | null>(null);
  const [receiptName, setReceiptName] = useState<string | null>(null);
  const [touched, setTouched] = useState({ amount: false, ref: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  // Aynı bildirim (tutar+referans) için anahtar korunur: ağ hatasında yeniden gönderim çift işlemez.
  const keyRef = useRef<{ sig: string; key: string } | null>(null);

  const parsed = parseAmount(amount);
  const refOk = ref.trim().length >= 3 && ref.trim().length <= 64;
  const amountErr = touched.amount && !parsed ? t("wal.amountInvalid") : null;
  const refErr = touched.ref && !refOk ? t("wal.refInvalid") : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setTouched({ amount: true, ref: true });
    if (!parsed || !refOk || busy) return;
    const sig = `${parsed}|${ref.trim()}`;
    if (!keyRef.current || keyRef.current.sig !== sig) keyRef.current = { sig, key: newIdempotencyKey() };
    setBusy(true);
    setError(null);
    setOk(null);
    try {
      const r = await api.deposit({ amount: parsed, bankReference: ref.trim(), idempotencyKey: keyRef.current.key, receiptData });
      setOk(r);
      keyRef.current = null;
      setAmount("");
      setRef("");
      setReceiptData(null);
      setReceiptName(null);
      setTouched({ amount: false, ref: false });
      onDone();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={t("wal.deposit")} id="deposit">
      <form onSubmit={submit} className="space-y-4" noValidate>
        <p className="text-[13px] text-fg-muted">{t("wal.depositDesc")}</p>
        <fieldset disabled={isViewer} className="space-y-4 disabled:opacity-60">
        <Field id="d-amount" label={t("wal.amount")} hint={t("wal.amountHint")} error={amountErr}>
          <input
            id="d-amount"
            inputMode="decimal"
            autoComplete="off"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onBlur={() => setTouched((s) => ({ ...s, amount: true }))}
            aria-invalid={!!amountErr}
            aria-describedby={amountErr ? "d-amount-err" : "d-amount-hint"}
            placeholder="0,00"
            className={`${inputCls} num text-right`}
          />
        </Field>
        <Field id="d-ref" label={t("wal.ref")} hint={t("wal.refHint")} error={refErr}>
          <input
            id="d-ref"
            autoComplete="off"
            maxLength={64}
            value={ref}
            onChange={(e) => setRef(e.target.value)}
            onBlur={() => setTouched((s) => ({ ...s, ref: true }))}
            aria-invalid={!!refErr}
            aria-describedby={refErr ? "d-ref-err" : "d-ref-hint"}
            className={`${inputCls} font-mono`}
          />
        </Field>

        <Field id="d-receipt" label={t("wal.receiptLabel")} hint={t("wal.receiptHint")}>
          <input
            id="d-receipt"
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) {
                setReceiptData(null);
                setReceiptName(null);
                return;
              }
              if (file.size > 300 * 1024) {
                setError(new ApiFailure("INVALID_RECEIPT", t("wal.receiptTooBig"), 400));
                e.target.value = "";
                return;
              }
              setError(null);
              setReceiptName(file.name);
              const reader = new FileReader();
              reader.onload = () => setReceiptData(typeof reader.result === "string" ? reader.result : null);
              reader.readAsDataURL(file);
            }}
            className="block w-full text-xs text-fg-muted file:mr-3 file:rounded-md file:border file:border-line-strong file:bg-surface-2 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-fg hover:file:bg-surface"
          />
          {receiptName && <p className="mt-1 text-xs text-ok">{receiptName}</p>}
        </Field>
        </fieldset>

        <div aria-live="polite">
          {ok && (
            <p className="flex items-start gap-2 rounded-lg bg-ok-soft p-3 text-[13px] text-fg">
              <Icon name="check" className="mt-0.5 text-ok" />
              {ok.duplicate ? t("wal.duplicate") : t("wal.sent", { amount: money(ok.request.amount, lang) })}
            </p>
          )}
          {error !== null && (
            <p role="alert" className="flex items-start gap-2 rounded-lg bg-err-soft p-3 text-[13px] text-err">
              <Icon name="alert" className="mt-0.5" />
              {error instanceof ApiFailure && error.code === "NETWORK" ? t("result.netError") : errorText(t, error)}
            </p>
          )}
        </div>

        <Button type="submit" variant="primary" className="w-full" disabled={busy || isViewer} aria-busy={busy}>
          {isViewer ? "İzleyici modunda kapalı" : busy ? t("wal.submitting") : t("wal.submit")}
        </Button>
        <p className="text-xs text-fg-subtle">
          {isViewer ? "Salt okunur izleyici hesabında havale bildirimi gönderilemez." : t("wal.protoNote")}
        </p>
      </form>
    </Card>
  );
}
