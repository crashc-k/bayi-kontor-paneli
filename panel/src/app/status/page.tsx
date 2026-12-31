"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, cx, Empty, ErrorState, Loading, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { api, type TxStatus } from "@/lib/api";
import { dateTime, formatPhone, money } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

function txStepIndex(status: TxStatus): number {
  if (status === "PENDING") return 1;
  if (status === "UNKNOWN_PENDING") return 2;
  return 3; // SUCCESS or FAILED (sonuçlandı / iade edildi)
}

export default function StatusPage() {
  const { lang } = usePrefs();
  const [autoRefresh, setAutoRefresh] = useState(true);
  const txs = useAsync(() => api.transactions({ limit: 15 }), []);
  const reqs = useAsync(() => api.depositRequests(), []);
  const { reload: reloadTxs } = txs;
  const { reload: reloadReqs } = reqs;

  useEffect(() => {
    if (!autoRefresh) return;
    const id = setInterval(() => {
      reloadTxs();
      reloadReqs();
    }, 15_000);
    return () => clearInterval(id);
  }, [autoRefresh, reloadTxs, reloadReqs]);

  const txList = txs.data?.transactions ?? [];
  const pendingFirst = [
    ...txList.filter((x) => x.status === "PENDING" || x.status === "UNKNOWN_PENDING"),
    ...txList.filter((x) => x.status !== "PENDING" && x.status !== "UNKNOWN_PENDING"),
  ];
  const reqList = reqs.data?.requests ?? [];

  return (
    <>
      <PageHeader
        title="İşlem Takip & Aşamalar"
        subtitle="Yükleme ve havale taleplerinin adım adım canlı durumu (bildirim sesi olmadan tek ekranda)"
        action={
          <div className="flex items-center gap-2">
            <Button size="sm" variant={autoRefresh ? "primary" : "secondary"} onClick={() => setAutoRefresh((v) => !v)}>
              {autoRefresh ? "Oto-yenileme: Açık (15 sn)" : "Oto-yenileme: Kapalı"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                txs.reload();
                reqs.reload();
              }}
            >
              Şimdi Yenile
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Card title="Yükleme Aşamaları" id="st-txs" bodyClass="p-4 space-y-3">
          {txs.loading && !txs.data ? (
            <Loading rows={5} />
          ) : txs.error ? (
            <ErrorState error={txs.error} onRetry={txs.reload} />
          ) : pendingFirst.length === 0 ? (
            <Empty text="Henüz takip edilecek yükleme yok." />
          ) : (
            pendingFirst.map((tx) => {
              const step = txStepIndex(tx.status);
              const finalLabel = tx.status === "SUCCESS" ? "Tamamlandı" : tx.status === "FAILED" ? "İade Edildi" : "Sonuç Bekleniyor";
              return (
                <div key={tx.id} className="rounded-lg border border-line bg-surface p-3.5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/transactions?id=${tx.id}`} className="font-medium hover:underline">
                        {formatPhone(tx.target_phone)} · {tx.package_title ?? "—"}
                      </Link>
                      <p className="num text-xs text-fg-subtle">{dateTime(tx.created_at, lang)}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="num text-sm font-semibold">{money(tx.amount, lang)}</span>
                      <StatusBadge status={tx.status} />
                    </div>
                  </div>
                  <ol className="mt-2 grid grid-cols-3 gap-2 text-[11px]">
                    <StepBadge active={step >= 1} done={step > 1} label="1. Talep & Bakiye" />
                    <StepBadge active={step >= 2} done={step > 2} label="2. Sağlayıcı Kontrolü" />
                    <StepBadge
                      active={step >= 3}
                      done={tx.status === "SUCCESS"}
                      warn={tx.status === "FAILED"}
                      label={`3. ${finalLabel}`}
                    />
                  </ol>
                </div>
              );
            })
          )}
        </Card>

        <Card title="Havale Talebi Aşamaları" id="st-deps" bodyClass="p-4 space-y-3">
          {reqs.loading && !reqs.data ? (
            <Loading rows={3} />
          ) : reqs.error ? (
            <ErrorState error={reqs.error} onRetry={reqs.reload} />
          ) : reqList.length === 0 ? (
            <Empty text="Henüz havale talebi yok." />
          ) : (
            reqList.slice(0, 10).map((r) => {
              const step = r.status === "PENDING" ? 2 : 3;
              return (
                <div key={r.id} className="rounded-lg border border-line bg-surface p-3 text-sm">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="num font-semibold">{money(r.amount, lang)}</span>
                    <span className="font-mono text-xs text-fg-muted">{r.bankReference}</span>
                  </div>
                  <ol className="grid grid-cols-3 gap-1.5 text-[11px]">
                    <StepBadge active done label="1. Bildirim" />
                    <StepBadge active={step >= 2} done={step > 2} label="2. Onay" />
                    <StepBadge
                      active={step >= 3}
                      done={r.status === "APPROVED"}
                      warn={r.status === "REJECTED"}
                      label={r.status === "APPROVED" ? "3. Eklendi" : r.status === "REJECTED" ? "3. Red" : "3. Bekliyor"}
                    />
                  </ol>
                </div>
              );
            })
          )}
        </Card>
      </div>
    </>
  );
}

function StepBadge({ active, done, warn, label }: { active?: boolean; done?: boolean; warn?: boolean; label: string }) {
  return (
    <li
      className={cx(
        "flex items-center gap-1 rounded-md border px-2 py-1.5 font-medium",
        done
          ? "border-ok/40 bg-ok-soft text-ok"
          : warn
            ? "border-err/40 bg-err-soft text-err"
            : active
              ? "border-warn/40 bg-warn-soft text-warn"
              : "border-line bg-surface-2 text-fg-subtle"
      )}
    >
      <Icon name={done ? "check" : warn ? "x" : "clock"} className="size-3 shrink-0" />
      <span className="truncate">{label}</span>
    </li>
  );
}
