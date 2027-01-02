"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { SupportBar } from "@/components/shell/SupportBar";
import { Icon } from "@/components/ui/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Button, Card, errorText, Field, inputCls } from "@/components/ui/primitives";
import { api, ApiFailure } from "@/lib/api";

export default function RegisterPage() {
  const { t } = usePrefs();
  const { setUser } = useAuth();
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!fullName.trim() || !email.trim() || !password) {
      setError(new ApiFailure("EMPTY_EMAIL_OR_PASSWORD", t("err.EMPTY_EMAIL_OR_PASSWORD"), 400));
      return;
    }
    if (password.length < 8) {
      setError(new ApiFailure("PASSWORD_TOO_SHORT", t("err.PASSWORD_TOO_SHORT"), 400));
      return;
    }
    if (password !== confirmPassword) {
      setError(new ApiFailure("PASSWORDS_MISMATCH", t("err.PASSWORDS_MISMATCH"), 400));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api.register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        confirmPassword,
      });
      setUser(r.user);
      router.replace("/");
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
          <span aria-hidden="true" className="grid size-11 place-items-center rounded-lg bg-accent text-base font-bold text-accent-fg">
            BK
          </span>
          <h1 className="text-xl font-semibold tracking-tight">{t("auth.registerTitle")}</h1>
          <p className="text-sm text-fg-muted">{t("auth.registerSubtitle")}</p>
        </div>

        <div className="rounded-lg border border-warn/40 bg-warn-soft/50 p-3 text-xs leading-relaxed text-fg">
          <p className="flex items-start gap-2 font-medium text-warn">
            <Icon name="lock" className="mt-0.5 size-4 shrink-0" />
            <span>
              Bu kayıt <strong>salt okunur İzleyici (Demo)</strong> hesabı açar. İçeride gerçek veya yapay para girişi, çıkışı, kontör yükleme ve bakiye işlemi yapılamaz.
            </span>
          </p>
        </div>

        <Card>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field id="reg-name" label={t("auth.fullName")}>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Örn: Ahmet Yılmaz"
                className={inputCls}
              />
            </Field>
            <Field id="reg-email" label={t("auth.email")}>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ornek@mail.com"
                className={inputCls}
              />
            </Field>
            <Field id="reg-password" label={t("auth.password")} hint="En az 8 karakter">
              <PasswordInput
                id="reg-password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={setPassword}
              />
            </Field>
            <Field id="reg-password2" label={t("auth.confirmPassword")}>
              <PasswordInput
                id="reg-password2"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={setConfirmPassword}
              />
            </Field>

            {error !== null && (
              <div role="alert" className="rounded-lg bg-err-soft p-3 text-[13px] text-err">
                <p className="flex items-start gap-2 font-medium">
                  <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
                  <span>{errorText(t, error)}</span>
                </p>
              </div>
            )}

            <Button type="submit" variant="primary" className="w-full" disabled={busy} aria-busy={busy}>
              {busy ? t("auth.registerSubmitting") : t("auth.registerSubmit")}
            </Button>
          </form>
        </Card>

        <p className="text-center text-sm text-fg-muted">
          {t("auth.hasAccount")}{" "}
          <Link href="/login" className="font-medium text-accent hover:underline">
            {t("auth.loginLink")}
          </Link>
        </p>
      </div>
    </main>
    </div>
  );
}
