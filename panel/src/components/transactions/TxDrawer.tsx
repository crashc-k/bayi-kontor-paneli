"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { Button, StatusBadge } from "@/components/ui/primitives";
import type { DictKey } from "@/i18n/dict";
import { api, type Tx } from "@/lib/api";
import { countryName } from "@/lib/countries";
import { useAsync } from "@/lib/useAsync";
import { dateTime, formatPhone, money } from "@/lib/format";

// Sağ çekmece: işlem ayrıntısı + durum geçmişi + yazdır. Yazdırırken yalnız .print-area görünür
// (globals.css @media print, body.printing-drawer).
export function TxDrawer({ tx, onClose }: { tx: Tx | null; onClose: () => void }) {
  const { t, lang } = usePrefs();
  const panelRef = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const [copied, setCopied] = useState(false);
  // Durum geçmişi: GET /api/transactions/[id] (transaction_events). Yüklenene dek oluşturma/son durumdan türetilir.
  const detail = useAsync(() => (tx ? api.transaction(tx.id) : Promise.resolve(null)), [tx?.id]);

  useEffect(() => {
    if (!tx) return;
    lastFocus.current = document.activeElement as HTMLElement;
    panelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panelRef.current) {
        // Odak çekmece içinde kalsın
        const f = panelRef.current.querySelectorAll<HTMLElement>("button, a[href], [tabindex]:not([tabindex='-1'])");
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      lastFocus.current?.focus?.();
    };
  }, [tx, onClose]);

  if (!tx) return null;

  const print = () => {
    document.body.classList.add("printing-drawer");
    const done = () => {
      document.body.classList.remove("printing-drawer");
      window.removeEventListener("afterprint", done);
    };
    window.addEventListener("afterprint", done);
    window.print();
  };

  const d = detail.data && detail.data.transaction.id === tx.id ? detail.data : null;
  const history: { status: Tx["status"]; at: string; note: string | null }[] = d
    ? d.events.map((e) => ({ status: e.status, at: e.created_at, note: e.note }))
    : [{ status: "PENDING", at: tx.created_at, note: null }, ...(tx.status !== "PENDING" ? [{ status: tx.status, at: tx.updated_at, note: null }] : [])];
  const operator = d?.transaction.operator ?? tx.operator;
  const country = d?.transaction.country ?? tx.country;

  const receiptText = [
    `${t("app.name")} — ${t("tx.receipt")}`,
    `Hedef: ${formatPhone(tx.target_phone)}`,
    `Paket: ${tx.package_title ?? "—"}`,
    `Tutar: ${money(tx.amount, lang)}`,
    `Durum: ${t(`status.${tx.status}` as DictKey)}`,
    tx.provider_ref ? `Ref/Kod: ${tx.provider_ref}` : null,
    `Tarih: ${dateTime(tx.created_at, lang)}`,
  ]
    .filter(Boolean)
    .join("\n");

  const copyRef = async () => {
    const val = tx.provider_ref ?? tx.id;
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* tarayıcı izni yok */
    }
  };

  const repeatHref =
    country === "DG"
      ? `/digital?target=${encodeURIComponent(tx.target_phone)}`
      : country && country !== "TR"
        ? `/international?phone=${encodeURIComponent(tx.target_phone)}`
        : `/domestic?phone=${encodeURIComponent(tx.target_phone)}`;

  return (
    <div className="fixed inset-0 z-40">
      <button type="button" aria-label={t("common.close")} tabIndex={-1} className="no-print absolute inset-0 bg-black/45" onClick={onClose} />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tx-drawer-title"
        tabIndex={-1}
        className="print-area absolute inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-line bg-surface outline-none"
      >
        <div className="flex h-14 items-center justify-between gap-3 border-b border-line px-5">
          <h2 id="tx-drawer-title" className="text-base font-semibold">
            <span className="no-print">{t("tx.detail")}</span>
            <span className="hidden print:inline">{t("tx.receipt")} · {t("app.name")}</span>
          </h2>
          <button type="button" onClick={onClose} className="no-print rounded-md p-1.5 text-fg-muted hover:bg-surface-2" aria-label={t("common.close")}>
            <Icon name="close" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="num text-lg font-semibold">{formatPhone(tx.target_phone)}</p>
              <p className="text-fg-muted">{tx.package_title ?? "—"}</p>
            </div>
            <p className="num text-xl font-semibold">{money(tx.amount, lang)}</p>
          </div>
          <StatusBadge status={tx.status} />

          <dl className="divide-y divide-line rounded-lg border border-line text-sm">
            {operator && <Item label={t("tx.operator")} value={<span>{operator}{country && country !== "TR" ? ` · ${countryName(country, lang)}` : ""}</span>} />}
            <Item label={t("result.txId")} value={<span className="font-mono text-xs break-all">{tx.id}</span>} />
            <Item label={t("tx.created")} value={<span className="num">{dateTime(tx.created_at, lang)}</span>} />
            <Item label={t("tx.updated")} value={<span className="num">{dateTime(tx.updated_at, lang)}</span>} />
            {tx.provider_ref && <Item label={t("result.ref")} value={<span className="font-mono text-xs">{tx.provider_ref}</span>} />}
            {tx.error_message && <Item label={t("result.reason")} value={<span className="font-mono text-xs">{tx.error_message}</span>} />}
            {typeof tx.reconcile_attempts === "number" && tx.reconcile_attempts > 0 && (
              <Item label={t("tx.reconcile")} value={<span className="num">{tx.reconcile_attempts}</span>} />
            )}
          </dl>

          <section aria-labelledby="tx-hist">
            <h3 id="tx-hist" className="mb-3 text-sm font-semibold">{t("tx.history")}</h3>
            <ol className="relative space-y-4 border-l border-line pl-5">
              {history.map((h, i) => (
                <li key={i} className="relative">
                  <span aria-hidden="true" className="absolute -left-[26px] top-1 size-3 rounded-full border-2 border-surface bg-line-strong" />
                  <p className="text-sm font-medium">{t(`status.${h.status}` as DictKey)}</p>
                  <p className="num text-xs text-fg-subtle">{dateTime(h.at, lang)}</p>
                  {h.note && <p className="mt-0.5 break-words text-xs text-fg-muted">{h.note}</p>}
                </li>
              ))}
            </ol>
            {detail.loading && !d ? (
              <p className="mt-3 text-xs text-fg-subtle">{t("common.loading")}</p>
            ) : d && d.eventsDerived ? (
              <p className="mt-3 text-xs text-fg-subtle">{t("tx.historyNote")}</p>
            ) : null}
          </section>
        </div>

        <div className="no-print space-y-2 border-t border-line p-4">
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(receiptText)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium hover:bg-surface-2"
            >
              WhatsApp Makbuz
            </a>
            <a
              href={`sms:?body=${encodeURIComponent(receiptText)}`}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium hover:bg-surface-2"
            >
              SMS
            </a>
            {tx.provider_ref && (
              <Button size="sm" variant="secondary" onClick={copyRef}>
                {copied ? "Kopyalandı ✓" : "Ref/Kod Kopyala"}
              </Button>
            )}
            <Link
              href={repeatHref}
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-accent/40 bg-accent-soft px-3 text-xs font-medium text-accent hover:opacity-90"
            >
              Tekrar Yükle
            </Link>
          </div>
          <div className="flex gap-2">
            <Button onClick={print} className="flex-1">
              <Icon name="print" />
              {t("tx.print")}
            </Button>
            <Button onClick={onClose} variant="ghost">
              {t("common.close")}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Item({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-3 py-2.5">
      <dt className="text-[13px] text-fg-muted">{label}</dt>
      <dd className="text-right">{value}</dd>
    </div>
  );
}
