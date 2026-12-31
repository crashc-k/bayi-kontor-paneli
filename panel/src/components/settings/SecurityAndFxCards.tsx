"use client";

import { useState } from "react";
import QRCode from "qrcode";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, cx, errorText, ErrorState, Field, inputCls, Loading } from "@/components/ui/primitives";
import { api } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

export function SecurityAndFxCards() {
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  return (
    <>
      <TotpCard />
      {isAdmin && <FxRatesCard />}
      {isAdmin && <AuditLogCard />}
    </>
  );
}

function TotpCard() {
  const { t } = usePrefs();
  const status = useAsync(() => api.totpStatus(), []);
  const [setupSecret, setSetupSecret] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const enabled = status.data?.enabled ?? false;

  const startSetup = async () => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const r = await api.totpAction({ action: "setup" });
      setSetupSecret(r.secret ?? null);
      if (r.otpauthUrl) {
        const url = await QRCode.toDataURL(r.otpauthUrl, { width: 184, margin: 1 });
        setQrDataUrl(url);
      } else {
        setQrDataUrl(null);
      }
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (action: "enable" | "disable") => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      await api.totpAction({ action, code });
      setSetupSecret(null);
      setQrDataUrl(null);
      setCode("");
      setMsg(action === "enable" ? "2FA etkinleştirildi." : "2FA kapatıldı.");
      status.reload();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="İki Adımlı Doğrulama (2FA)"
      id="s-2fa"
      action={
        <span className={cx("rounded-full px-2.5 py-0.5 text-xs font-medium", enabled ? "bg-ok-soft text-ok" : "bg-surface-2 text-fg-muted")}>
          {enabled ? "Aktif" : "Kapalı"}
        </span>
      }
    >
      <p className="mb-3 text-[13px] text-fg-muted">
        Google Authenticator / Authy ile girişte 6 haneli doğrulama kodu ister.
      </p>
      {!enabled && !setupSecret && (
        <Button onClick={startSetup} disabled={busy}>
          <Icon name="lock" className="size-4" />
          2FA Kurulumunu Başlat
        </Button>
      )}
      {setupSecret && (
        <div className="space-y-3 rounded-lg border border-line bg-surface-2 p-3 text-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {qrDataUrl && (
              <div className="shrink-0 self-center rounded-lg border border-line bg-white p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qrDataUrl} alt="2FA QR kodu" width={160} height={160} className="size-40" />
              </div>
            )}
            <div className="min-w-0 space-y-2">
              <p className="text-xs font-medium text-fg">
                Google Authenticator veya Authy ile QR kodu okutun.
              </p>
              <p className="text-xs text-fg-muted">
                Okutamıyorsanız gizli anahtarı elle ekleyin:
              </p>
              <p className="select-all break-all rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-xs font-semibold">
                {setupSecret}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-40">
              <Field id="totp-en" label="6 haneli kod">
                <input
                  id="totp-en"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className={`${inputCls} font-mono`}
                />
              </Field>
            </div>
            <Button variant="primary" onClick={() => confirm("enable")} disabled={busy || code.length !== 6}>
              Doğrula ve Aç
            </Button>
          </div>
        </div>
      )}
      {enabled && (
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-40">
            <Field id="totp-dis" label="Kapatmak için 6 haneli kod">
              <input
                id="totp-dis"
                inputMode="numeric"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className={`${inputCls} font-mono`}
              />
            </Field>
          </div>
          <Button variant="ghost" onClick={() => confirm("disable")} disabled={busy || code.length !== 6}>
            2FA Kapat
          </Button>
        </div>
      )}
      {msg && <p className="mt-2 text-xs text-ok">{msg}</p>}
      {err !== null && <p role="alert" className="mt-2 text-xs text-err">{errorText(t, err)}</p>}
    </Card>
  );
}

function FxRatesCard() {
  const { t } = usePrefs();
  const fx = useAsync(() => api.fxRates(), []);
  const [cur, setCur] = useState("USD");
  const [rate, setRate] = useState("36.50");
  const [markup, setMarkup] = useState("10");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [warn, setWarn] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);

  const save = async (reprice: boolean) => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    setWarn(null);
    try {
      const r = await api.saveFxRate({
        currency: cur,
        tryRate: Number(rate.replace(",", ".")),
        markupPct: Number(markup.replace(",", ".")),
        reprice,
      });
      if (r.notice) setWarn(r.notice);
      else setMsg(reprice ? `${r.currency} kuru kaydedildi (${r.updatedPackages} paket yeniden fiyatlandı).` : `${r.currency} kuru kaydedildi.`);
      fx.reload();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Döviz Kuru & Otomatik Fiyatlandırma" id="s-fx">
      <p className="mb-3 text-[13px] text-fg-muted">
        Yurt dışı paket maliyetlerini güncel kura ve kâr marjına göre otomatik TL satış fiyatına çevirir.
      </p>
      {fx.loading && !fx.data ? (
        <Loading rows={3} />
      ) : fx.error ? (
        <ErrorState error={fx.error} onRetry={fx.reload} />
      ) : (
        <div className="space-y-4">
          <div className="overflow-x-auto rounded-lg border border-line">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-line bg-surface-2 text-left text-xs text-fg-muted">
                  <th className="px-3 py-2">Döviz</th>
                  <th className="px-3 py-2 text-right">TL Kuru</th>
                  <th className="px-3 py-2 text-right">Marj (%)</th>
                </tr>
              </thead>
              <tbody>
                {(fx.data?.rates ?? []).map((r) => (
                  <tr key={r.currency} className="border-b border-line last:border-0">
                    <td className="px-3 py-2 font-mono font-semibold">{r.currency}</td>
                    <td className="num px-3 py-2 text-right">{Number(r.try_rate).toFixed(4)} ₺</td>
                    <td className="num px-3 py-2 text-right">%{Number(r.markup_pct).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field id="fx-cur" label="Döviz (3 harf)">
              <input id="fx-cur" maxLength={3} value={cur} onChange={(e) => setCur(e.target.value.toUpperCase())} className={`${inputCls} font-mono`} />
            </Field>
            <Field id="fx-rate" label="TL Kuru">
              <input id="fx-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} className={`${inputCls} num`} />
            </Field>
            <Field id="fx-markup" label="Marj (%)">
              <input id="fx-markup" inputMode="decimal" value={markup} onChange={(e) => setMarkup(e.target.value)} className={`${inputCls} num`} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => save(false)} disabled={busy}>Kuru Kaydet</Button>
            <Button variant="primary" onClick={() => save(true)} disabled={busy}>Kaydet ve Paketleri Güncelle</Button>
          </div>
          {msg && <p className="text-xs text-ok">{msg}</p>}
          {warn && <p role="status" className="text-xs text-warn">{warn}</p>}
          {err !== null && <p role="alert" className="text-xs text-err">{errorText(t, err)}</p>}
        </div>
      )}
    </Card>
  );
}

function AuditLogCard() {
  const { lang } = usePrefs();
  const audit = useAsync(() => api.auditLogs(25), []);
  const logs = audit.data?.logs ?? [];
  return (
    <Card title="Yönetici İşlem Günlüğü (Audit Log)" id="s-audit">
      <p className="mb-3 text-[13px] text-fg-muted">
        Havale onay/red, manuel iade, kullanıcı açma ve kur güncellemeleri kalıcı olarak kaydedilir.
      </p>
      {audit.loading && !audit.data ? (
        <Loading rows={4} />
      ) : audit.error ? (
        <ErrorState error={audit.error} onRetry={audit.reload} />
      ) : logs.length === 0 ? (
        <p className="text-xs text-fg-subtle">Henüz kaydedilmiş yönetici işlemi yok.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-line bg-surface-2 text-left text-fg-muted">
                <th className="px-3 py-2">Tarih</th>
                <th className="px-3 py-2">Yönetici</th>
                <th className="px-3 py-2">İşlem</th>
                <th className="px-3 py-2">Not</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id} className="border-b border-line last:border-0">
                  <td className="num whitespace-nowrap px-3 py-2 text-fg-muted">{dateTime(l.created_at, lang)}</td>
                  <td className="px-3 py-2 font-mono">{l.actor_email}</td>
                  <td className="px-3 py-2 font-semibold">{l.action}</td>
                  <td className="max-w-[200px] truncate px-3 py-2 text-fg-muted">{l.note ?? l.target_id ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
