"use client";

import Link from "next/link";
import { useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { SupportBar } from "@/components/shell/SupportBar";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, errorText, Field, inputCls } from "@/components/ui/primitives";
import { api, ApiFailure } from "@/lib/api";

export default function ForgotPasswordPage() {
  const { t, lang } = usePrefs();
  const [identifier, setIdentifier] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"email" | "admin" | null>(null);
  const [error, setError] = useState<unknown>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!identifier.trim()) {
      setError(new ApiFailure("INVALID_EMAIL_FORMAT", t("err.INVALID_EMAIL_FORMAT"), 400));
      return;
    }
    setBusy(true);
    setError(null);
    setMode(null);
    try {
      const r = await api.forgotPassword({ identifier: identifier.trim() });
      setMode(r.mode);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <SupportBar />
      <main className="grid flex-1 place-items-center px-4 py-10">
      <div className="w-full max-w-sm space-y-5">
        <div>
          <Link href="/" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
            ← {t("auth.backHome")}
          </Link>
        </div>
        <div className="flex flex-col items-center gap-2 text-center">
          <span aria-hidden="true" className="grid size-11 place-items-center rounded-lg bg-accent text-accent-fg">
            <Icon name="lock" className="size-5" />
          </span>
          <h1 className="text-xl font-semibold tracking-tight">{t("auth.forgotPassword")}</h1>
          <p className="text-sm text-fg-muted">
            {lang === "en"
              ? "Enter your email address or dealer code to request a password reset."
              : "Şifre sıfırlama talebi için e-posta adresinizi veya bayi kodunuzu girin."}
          </p>
        </div>

        <Card>
          {mode ? (
            <div className="space-y-3 text-sm">
              <p className="flex items-start gap-2 rounded-lg bg-ok-soft p-3 text-ok">
                <Icon name="check" className="mt-0.5 size-4 shrink-0" />
                <span>
                  {mode === "email"
                    ? lang === "en"
                      ? "If the account exists, a 30-minute reset link has been sent to its email address."
                      : "Hesap kayıtlıysa şifre sıfırlama bağlantısı 30 dakikalık süreyle e-posta adresinize gönderildi."
                    : lang === "en"
                      ? "If the account exists, a secure reset request has been logged for the administrator."
                      : "Hesap kayıtlıysa yöneticinize güvenli şifre sıfırlama talebiniz iletildi. Yönetici panelinden yeni geçici şifre atanabilir."}
                </span>
              </p>
              <Link href="/login" className="block text-center text-sm font-medium text-accent hover:underline">
                ← {t("auth.loginLink")}
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4" noValidate>
              <Field id="fp-id" label={t("auth.identifier")}>
                <input
                  id="fp-id"
                  type="text"
                  autoFocus
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={lang === "en" ? "dealer@example.com or 10001" : "bayi@ornek.com veya 10001"}
                  className={inputCls}
                />
              </Field>
              {error !== null && (
                <p role="alert" className="flex items-start gap-2 rounded-lg bg-err-soft p-3 text-[13px] text-err">
                  <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
                  <span>{errorText(t, error)}</span>
                </p>
              )}
              <Button type="submit" variant="primary" className="w-full" disabled={busy} aria-busy={busy}>
                {busy
                  ? lang === "en"
                    ? "Sending…"
                    : "Gönderiliyor…"
                  : lang === "en"
                    ? "Send reset request"
                    : "Sıfırlama talebi gönder"}
              </Button>
            </form>
          )}
        </Card>

        <p className="text-center text-sm text-fg-muted">
          <Link href="/login" className="font-medium text-accent hover:underline">
            ← {t("auth.loginLink")}
          </Link>
        </p>
      </div>
    </main>
    </div>
  );
}
