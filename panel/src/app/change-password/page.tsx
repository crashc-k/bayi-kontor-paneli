"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Button, Card, errorText, Field, inputCls } from "@/components/ui/primitives";
import { api, ApiFailure } from "@/lib/api";

export default function ChangePasswordPage() {
  const { user, setUser, logout, loggingOut } = useAuth();
  const { t } = usePrefs();
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [needTotp, setNeedTotp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ok, setOk] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const forced = Boolean(user?.mustChangePassword);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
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
    setOk(false);
    try {
      await api.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
        ...(needTotp ? { totpCode: totpCode.trim() } : {}),
      });
      if (user) setUser({ ...user, mustChangePassword: false });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTotpCode("");
      setNeedTotp(false);
      setOk(true);
      if (forced) router.replace("/");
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
      <div className="w-full max-w-md space-y-4">
        <div className="text-center">
          <span aria-hidden="true" className="mx-auto mb-2 grid size-11 place-items-center rounded-lg bg-accent text-accent-fg">
            <Icon name="lock" className="size-5" />
          </span>
          <h1 className="text-xl font-semibold">Şifre Değiştir</h1>
          {user && <p className="mt-1 font-mono text-xs text-fg-muted">{user.email}</p>}
          <p className="mt-1 text-sm text-fg-muted">
            {forced
              ? "İlk girişinizde güvenlik için yeni bir şifre belirlemeniz gerekiyor."
              : "Hesabınız için yeni ve güçlü bir şifre belirleyin."}
          </p>
        </div>

        <Card>
          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field id="cp-current" label="Mevcut şifre">
              <PasswordInput id="cp-current" value={currentPassword} onChange={setCurrentPassword} required />
            </Field>
            <Field id="cp-new" label="Yeni şifre" hint="En az 8 karakter">
              <PasswordInput id="cp-new" value={newPassword} onChange={setNewPassword} autoComplete="new-password" required minLength={8} />
            </Field>
            <Field id="cp-confirm" label="Yeni şifre (tekrar)">
              <PasswordInput id="cp-confirm" value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" required minLength={8} />
            </Field>
            {needTotp && (
              <Field id="cp-totp" label="2FA Kodu (6 hane)">
                <input
                  id="cp-totp"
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

            {ok && (
              <div className="space-y-2 rounded-lg bg-ok-soft p-3 text-[13px] text-ok">
                <p className="flex items-center gap-2 font-medium">
                  <Icon name="check" className="size-4" />
                  Şifreniz güncellendi. Diğer açık oturumlar kapatıldı.
                </p>
                {!forced && (
                  <Link href="/" className="inline-block pl-6 text-xs font-semibold text-accent hover:underline">
                    Ana sayfaya dön →
                  </Link>
                )}
              </div>
            )}
            {error !== null && (
              <p role="alert" className="flex items-start gap-2 rounded-lg bg-err-soft p-3 text-[13px] text-err">
                <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
                {errorText(t, error)}
              </p>
            )}

            <Button type="submit" variant="primary" className="w-full" disabled={busy}>
              {busy ? "Güncelleniyor…" : "Şifreyi Güncelle"}
            </Button>
          </form>
        </Card>

        <div className="flex items-center justify-center gap-4 text-xs text-fg-muted">
          {!forced && (
            <Link href="/settings" className="hover:text-fg hover:underline">
              ← Ayarlara dön
            </Link>
          )}
          <button
            type="button"
            disabled={loggingOut}
            onClick={() => void logout()}
            className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1 font-medium text-err hover:bg-err-soft disabled:opacity-50"
          >
            <Icon name="logout" className="size-3.5" />
            {loggingOut ? "…" : "Çıkış yap"}
          </button>
        </div>
      </div>
    </main>
  );
}
