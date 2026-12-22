"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, errorText, Field, inputCls } from "@/components/ui/primitives";
import { api, ApiFailure, IS_DEV } from "@/lib/api";

export default function LoginPage() {
  const { t } = usePrefs();
  const { setUser } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needTotp, setNeedTotp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !email.trim() || !password) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.login({ email: email.trim(), password, ...(needTotp ? { totpCode: totpCode.trim() } : {}) });
      setUser(r.user);
      router.replace("/");
    } catch (err) {
      if (err instanceof ApiFailure && err.code === "TOTP_REQUIRED") {
        setNeedTotp(true);
      }
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4 py-10">
      <div className="w-full max-w-sm space-y-5">
        <div className="flex flex-col items-center gap-2 text-center">
          <span aria-hidden="true" className="grid size-11 place-items-center rounded-lg bg-accent text-base font-bold text-accent-fg">
            BK
          </span>
          <h1 className="text-xl font-semibold tracking-tight">{t("app.name")}</h1>
          <p className="text-sm text-fg-muted">{t("auth.subtitle")}</p>
        </div>

        <Card>
          <form onSubmit={submit} className="space-y-4">
            <Field id="login-email" label={t("auth.email")}>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="bayi@ornek.com"
                className={inputCls}
              />
            </Field>
            <Field id="login-password" label={t("auth.password")}>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputCls}
              />
            </Field>

            {needTotp && (
              <Field id="login-totp" label="2FA Kodu (6 hane)">
                <input
                  id="login-totp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  required
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                  className={`${inputCls} font-mono tracking-widest`}
                />
              </Field>
            )}

            {error !== null && (
              <p role="alert" className="flex items-start gap-2 rounded-lg bg-err-soft p-3 text-[13px] text-err">
                <Icon name="alert" className="mt-0.5 size-4" />
                {errorText(t, error)}
              </p>
            )}

            <Button type="submit" variant="primary" className="w-full" disabled={busy} aria-busy={busy}>
              {busy ? t("auth.submitting") : t("auth.submit")}
            </Button>
          </form>
        </Card>

        {IS_DEV && (
          <div className="rounded-lg border border-dashed border-line-strong bg-surface p-3 text-xs text-fg-muted">
            <p className="mb-1 font-semibold text-fg">{t("auth.devTitle")}</p>
            <p className="font-mono">Bayi: test-bayi@panel.local / bayi1234</p>
            <p className="font-mono">Admin: admin@panel.local / admin1234</p>
          </div>
        )}
      </div>
    </main>
  );
}
