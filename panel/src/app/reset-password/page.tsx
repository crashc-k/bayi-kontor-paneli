"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { SupportBar } from "@/components/shell/SupportBar";
import { Icon } from "@/components/ui/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Button, Card, errorText, Field, inputCls, Loading } from "@/components/ui/primitives";
import { api, ApiFailure } from "@/lib/api";

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="grid min-h-dvh place-items-center bg-bg px-4 py-10">
          <div className="w-full max-w-sm">
            <Loading rows={4} />
          </div>
        </main>
      }
    >
      <ResetPasswordInner />
    </Suspense>
  );
}

function ResetPasswordInner() {
  const { t, lang } = usePrefs();
  const sp = useSearchParams();
  const queryToken = sp.get("token") ?? "";
  const [token, setToken] = useState(queryToken);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (token.trim().length < 20) {
      setError(new ApiFailure("INVALID_RESET_TOKEN", t("err.INVALID_RESET_TOKEN"), 400));
      return;
    }
    if (newPassword.length < 8) {
      setError(new ApiFailure("PASSWORD_TOO_SHORT", t("err.PASSWORD_TOO_SHORT"), 400));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(new ApiFailure("PASSWORDS_MISMATCH", t("err.PASSWORDS_MISMATCH"), 400));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.resetPassword({ token: token.trim(), newPassword, confirmPassword });
      setDone(true);
      setNewPassword("");
      setConfirmPassword("");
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
          <h1 className="text-xl font-semibold tracking-tight">
            {lang === "en" ? "Set New Password" : "Yeni Şifre Belirle"}
          </h1>
          <p className="text-sm text-fg-muted">
            {lang === "en"
              ? "Choose a strong new password for your account."
              : "Hesabınız için en az 8 karakterli yeni bir şifre belirleyin."}
          </p>
        </div>

        <Card>
          {done ? (
            <div className="space-y-3 text-sm">
              <p className="flex items-start gap-2 rounded-lg bg-ok-soft p-3 text-ok">
                <Icon name="check" className="mt-0.5 size-4 shrink-0" />
                <span>
                  {lang === "en"
                    ? "Your password has been updated and old sessions have been signed out."
                    : "Şifreniz güncellendi ve eski oturumlarınız kapatıldı."}
                </span>
              </p>
              <Link href="/login" className="block text-center text-sm font-medium text-accent hover:underline">
                {t("auth.loginLink")} →
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4" noValidate>
              {!queryToken && (
                <Field id="rp-token" label={lang === "en" ? "Reset code" : "Sıfırlama kodu"}>
                  <input
                    id="rp-token"
                    type="text"
                    autoFocus
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    className={`${inputCls} font-mono text-xs`}
                  />
                </Field>
              )}
              <Field id="rp-pwd" label={lang === "en" ? "New password" : "Yeni şifre"} hint="En az 8 karakter">
                <PasswordInput
                  id="rp-pwd"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={setNewPassword}
                />
              </Field>
              <Field id="rp-pwd2" label={t("auth.confirmPassword")}>
                <PasswordInput
                  id="rp-pwd2"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={setConfirmPassword}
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
                    ? "Saving…"
                    : "Kaydediliyor…"
                  : lang === "en"
                    ? "Update password"
                    : "Şifreyi güncelle"}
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
