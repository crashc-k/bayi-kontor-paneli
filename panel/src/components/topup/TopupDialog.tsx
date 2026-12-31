"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { useSummary } from "@/components/providers/Summary";
import { Icon, type IconName } from "@/components/ui/Icon";
import { brandImageOf } from "@/components/ui/BrandShowcase";
import { BrandMark, CategoryBadge } from "@/components/ui/Visuals";
import { Button, cx, errorText, Modal } from "@/components/ui/primitives";
import type { DictKey } from "@/i18n/dict";
import { api, ApiFailure, newIdempotencyKey, type Pkg, type TopupResult, type TxStatus } from "@/lib/api";
import { categoryOf } from "@/lib/categories";
import { countryName } from "@/lib/countries";
import { Flag } from "@/components/ui/Flag";
import { formatPhone, money } from "@/lib/format";

type Phase = "confirm" | "submitting" | "result" | "error";

// Onay → gönderim → sonuç. idempotencyKey istemcide üretilir; aynı paket+numara için onay ekranı
// açık kaldıkça (çift tıklama, ağ hatası sonrası yeniden gönderme) AYNI anahtar kullanılır.
// Anahtar yalnız sonuç görülüp "Yeni yükleme" denince ya da paket/numara değişince yenilenir.
export function TopupDialog({
  open,
  pkg,
  phone,
  onClose,
  onFinished,
}: {
  open: boolean;
  pkg: Pkg | null;
  phone: string;
  onClose: () => void;
  onFinished?: () => void;
}) {
  const { user } = useAuth();
  const isViewer = user?.role === "VIEWER";
  const { t, lang } = usePrefs();
  const summary = useSummary();
  const [phase, setPhase] = useState<Phase>("confirm");
  const [result, setResult] = useState<TopupResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  // Idempotency anahtarı paket+numara imzasına bağlı; kapatıp aynı imzayla açınca korunur, sonuç görülünce silinir.
  const [idem, setIdem] = useState<{ sig: string; key: string } | null>(null);
  const [seen, setSeen] = useState<string | null>(null);
  const inFlight = useRef(false);

  const sig = pkg ? `${pkg.id}|${phone}` : "";

  // Açılış / imza değişiminde durumu sıfırla: render sırasında türetilir (efekt içinde setState yok).
  const stamp = open ? sig : null;
  if (stamp !== seen) {
    setSeen(stamp);
    if (stamp !== null) {
      setPhase("confirm");
      setResult(null);
      setError(null);
      if (!idem || idem.sig !== sig) setIdem({ sig, key: newIdempotencyKey() });
    }
  }

  if (!pkg) return null;

  const balance = summary.data ? Number(summary.data.balance) : null;
  const price = Number(pkg.price);
  const after = balance === null ? null : balance - price;
  const insufficient = after !== null && after < 0;

  const submit = async () => {
    if (inFlight.current || !idem) return; // çift tıklama: ikinci istek gönderilmez
    inFlight.current = true;
    setPhase("submitting");
    setError(null);
    try {
      const r = await api.topup({ packageId: pkg.id, phone, idempotencyKey: idem.key });
      setResult(r);
      setPhase("result");
      summary.reload();
    } catch (e) {
      setError(e);
      setPhase("error");
      if (e instanceof ApiFailure && e.code === "INSUFFICIENT_BALANCE") summary.reload();
    } finally {
      inFlight.current = false;
    }
  };

  const finish = () => {
    setIdem(null); // sonuç görüldü: sonraki yükleme yeni anahtar alır
    onFinished?.();
    onClose();
  };

  const close = () => {
    if (phase === "submitting") return;
    if (phase === "result") return finish();
    onClose(); // onay/hata ekranından çıkış: anahtar aynı paket+numara için korunur
  };

  const retryable =
    error instanceof ApiFailure && (error.code === "NETWORK" || error.status >= 500 || error.code === "IDEMPOTENCY_KEY_CONFLICT");

  const operatorLabel = pkg.type === "international" ? (
    <span className="inline-flex items-center gap-1.5"><Flag code={pkg.countryCode} /><BrandMark name={pkg.operator} size="xs" />{countryName(pkg.countryCode, lang)} · {pkg.operator}</span>
  ) : (
    <span className="inline-flex items-center gap-1.5"><BrandMark name={pkg.operator} size="xs" />{pkg.operator}</span>
  );
  const pkgCat = categoryOf(pkg);
  const brandImg = brandImageOf(pkg.operator);

  return (
    <Modal open={open} onClose={close} labelId="topup-dialog-title" dismissable={phase !== "submitting"} title={phase === "result" && result ? t(`result.${result.transaction.status}.title` as DictKey) : t("confirm.title")}>
      {(phase === "confirm" || phase === "submitting" || phase === "error") && (
        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-xl border border-line bg-surface-2 px-3.5 py-3">
            {brandImg && (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={brandImg} alt="" aria-hidden="true" className="pointer-events-none absolute inset-0 size-full object-cover opacity-20" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-surface/65" />
              </>
            )}
            <div className="relative flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BrandMark name={pkg.operator} size="md" />
                <CategoryBadge category={pkgCat} size="md" />
              </div>
              <Icon name="chevronRight" className="size-4 text-fg-subtle" />
              <div className="flex min-w-0 items-center gap-1.5">
                <Icon name={pkg.type === "digital" ? "gamepad" : "phone"} className="size-4 text-fg-muted" />
                <span className="num truncate text-sm font-semibold">{formatPhone(phone)}</span>
              </div>
              <span className="num shrink-0 rounded-lg bg-accent-soft px-2.5 py-1 text-sm font-bold text-accent">
                {money(pkg.price, lang)}
              </span>
            </div>
          </div>
          <p className="text-fg-muted">{t("confirm.desc")}</p>
          <dl className="divide-y divide-line rounded-lg border border-line">
            <Row label={t("confirm.operator")} value={operatorLabel} />
            <Row label={pkg.type === "digital" ? t("confirm.targetId") : t("confirm.phone")} value={<span className="num">{formatPhone(phone)}</span>} />
            <Row label={t("confirm.package")} value={pkg.title} />
            <Row label={t("confirm.amount")} value={<span className="num text-base font-semibold">{money(pkg.price, lang)}</span>} />
            {after !== null && (
              <Row label={t("confirm.balanceAfter")} value={<span className={cx("num", insufficient && "text-err")}>{money(after, lang)}</span>} />
            )}
          </dl>

          {isViewer && phase === "confirm" && (
            <p role="note" className="flex items-start gap-2 rounded-lg bg-warn-soft/60 p-3 text-[13px] text-fg">
              <Icon name="lock" className="mt-0.5 size-4 shrink-0 text-warn" />
              İzleyici (demo) modunda kontör yükleme ve bakiye işlemi kapalıdır.
            </p>
          )}

          {insufficient && !isViewer && phase === "confirm" && (
            <p role="alert" className="flex items-start gap-2 rounded-lg bg-err-soft p-3 text-[13px] text-err">
              <Icon name="alert" className="mt-0.5" />
              {t("confirm.insufficient")}
            </p>
          )}

          {phase === "error" && (
            <div role="alert" className="flex items-start gap-2 rounded-lg bg-err-soft p-3 text-[13px] text-err">
              <Icon name="alert" className="mt-0.5" />
              <span>{error instanceof ApiFailure && error.code === "NETWORK" ? t("result.netError") : errorText(t, error)}</span>
            </div>
          )}

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button onClick={close} disabled={phase === "submitting"}>
              <Icon name="close" className="size-4" />
              {t("common.cancel")}
            </Button>
            {phase === "error" && !retryable ? null : (
              <Button variant="primary" onClick={submit} disabled={phase === "submitting" || insufficient || isViewer} aria-busy={phase === "submitting"}>
                {isViewer ? (
                  "İzleyici modunda kapalı"
                ) : phase === "submitting" ? (
                  <>
                    <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />
                    {t("confirm.submitting")}
                  </>
                ) : phase === "error" ? (
                  t("result.retrySame")
                ) : (
                  <>
                    <Icon name="check" className="size-4" />
                    {t("confirm.submit")}
                  </>
                )}
              </Button>
            )}
          </div>
          <p className="sr-only" aria-live="polite">
            {phase === "submitting" ? t("confirm.submitting") : ""}
          </p>
        </div>
      )}

      {phase === "result" && result && <ResultView result={result} phone={phone} isDigital={pkg.type === "digital"} onNew={finish} />}
    </Modal>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 px-3 py-2.5">
      <dt className="whitespace-nowrap text-[13px] text-fg-muted">{label}</dt>
      <dd className="min-w-0 break-all text-right text-sm font-medium">{value}</dd>
    </div>
  );
}

const RESULT_STYLE: Record<TxStatus, { icon: IconName; cls: string }> = {
  SUCCESS: { icon: "check", cls: "bg-ok-soft text-ok" },
  FAILED: { icon: "undo", cls: "bg-err-soft text-err" },
  UNKNOWN_PENDING: { icon: "alert", cls: "bg-warn-soft text-warn" },
  PENDING: { icon: "clock", cls: "bg-info-soft text-info" },
};

function ResultView({ result, phone, isDigital, onNew }: { result: TopupResult; phone: string; isDigital: boolean; onNew: () => void }) {
  const { user } = useAuth();
  const isViewer = user?.role === "VIEWER";
  const { t, lang } = usePrefs();
  const [copied, setCopied] = useState(false);
  const tx = result.transaction;
  const s = RESULT_STYLE[tx.status] ?? RESULT_STYLE.PENDING;
  const vars = { amount: money(tx.amount, lang), phone: formatPhone(phone) };
  const bodyKey = tx.status === "SUCCESS" && isDigital ? "result.SUCCESS.bodyDigital" : (`result.${tx.status}.body` as DictKey);
  const shareText = `${t("app.name")}: ${t(bodyKey, vars)}${tx.provider_ref ? `\nRef/Kod: ${tx.provider_ref}` : ""}`;

  const copyRef = async () => {
    if (!tx.provider_ref) return;
    try {
      await navigator.clipboard.writeText(tx.provider_ref);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* izin yok */
    }
  };

  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <div className={cx("flex items-start gap-3 rounded-lg p-3.5", s.cls)}>
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-surface/60">
          <Icon name={s.icon} className="size-5" />
        </span>
        <p className="text-sm leading-relaxed text-fg">{t(bodyKey, vars)}</p>
      </div>
      {result.duplicate && <p className="rounded-lg border border-line p-3 text-[13px] text-fg-muted">{t("result.duplicate")}</p>}
      <dl className="divide-y divide-line rounded-lg border border-line text-sm">
        <Row label={t("result.txId")} value={<span className="font-mono text-xs">{tx.id}</span>} />
        {tx.provider_ref && <Row label={t("result.ref")} value={<span className="font-mono text-xs">{tx.provider_ref}</span>} />}
        {tx.error_message && <Row label={t("result.reason")} value={<span className="font-mono text-xs">{tx.error_message}</span>} />}
      </dl>
      {tx.status === "SUCCESS" && (
        <div className="flex flex-wrap gap-2">
          {tx.provider_ref && (
            <Button size="sm" variant="secondary" onClick={copyRef}>
              {copied ? "Kopyalandı ✓" : "Ref/Kod Kopyala"}
            </Button>
          )}
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium hover:bg-surface-2"
          >
            WhatsApp
          </a>
          <a
            href={`sms:?body=${encodeURIComponent(shareText)}`}
            className="inline-flex h-8 items-center rounded-lg border border-line-strong bg-surface px-3 text-xs font-medium hover:bg-surface-2"
          >
            SMS
          </a>
        </div>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Link href={`/transactions?id=${tx.id}`} className="inline-flex h-10 items-center justify-center rounded-lg border border-line-strong px-4 text-sm font-medium hover:bg-surface-2">
          {t("result.goTx")}
        </Link>
        <Button variant="primary" onClick={onNew}>
          {t("result.new")}
        </Button>
      </div>
    </div>
  );
}
