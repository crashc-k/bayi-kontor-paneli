"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { SupportBar } from "@/components/shell/SupportBar";
import { Flag } from "@/components/ui/Flag";
import { Icon } from "@/components/ui/Icon";
import { LangSwitcher } from "@/components/ui/LangSwitcher";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { BrandMark, CategoryBadge } from "@/components/ui/Visuals";
import { Button, Card, errorText, Field, inputCls } from "@/components/ui/primitives";
import { api, ApiFailure, IS_DEV } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";

const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() || "";
const SUPPORT_WHATSAPP = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.replace(/\D/g, "") || "";

export default function LoginPage() {
  return (
    <Suspense fallback={<main className="grid min-h-dvh place-items-center bg-bg" />}>
      <LoginInner />
    </Suspense>
  );
}

function LoginInner() {
  const { t, lang, resolvedTheme, setTheme } = usePrefs();
  const { setUser } = useAuth();
  const router = useRouter();
  const sp = useSearchParams();
  const logoutError = sp.get("logoutError") === "1";
  const stats = useAsync(() => api.publicStats(), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [totpCode, setTotpCode] = useState("");
  const [needTotp, setNeedTotp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const errCode = error instanceof ApiFailure ? error.code : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) {
      setError(new ApiFailure("EMPTY_EMAIL_OR_PASSWORD", t("err.EMPTY_EMAIL_OR_PASSWORD"), 400));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await api.login({
        identifier: email.trim(),
        password,
        rememberMe,
        ...(needTotp ? { totpCode: totpCode.trim() } : {}),
      });
      setUser(r.user);
      router.replace(r.user.mustChangePassword ? "/change-password" : "/");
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
    <div className="flex min-h-dvh flex-col bg-bg">
      <SupportBar />
      <main className="relative grid flex-1 place-items-center px-4 py-10">
        <div className="start-4 top-4 absolute">
          <Link href="/" className="inline-flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">
            ← {t("auth.backHome")}
          </Link>
        </div>
        <div className="end-4 top-4 absolute flex items-center gap-1.5">
          <LangSwitcher />
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            aria-label={t("top.theme")}
            className="grid size-8 place-items-center rounded-lg border border-line bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg"
          >
            <Icon name={resolvedTheme === "dark" ? "sun" : "moon"} className="size-4" />
          </button>
        </div>
      <div className="grid w-full max-w-4xl items-center gap-8 lg:grid-cols-[minmax(0,384px)_minmax(0,1fr)]">
        <div className="mx-auto w-full max-w-sm space-y-5 lg:mx-0">
          <div className="flex flex-col items-center gap-2 text-center lg:items-start lg:text-left">
            <span aria-hidden="true" className="grid size-11 place-items-center rounded-lg bg-accent text-base font-bold text-accent-fg">
              BK
            </span>
            <h1 className="text-xl font-semibold tracking-tight">{t("app.name")}</h1>
            <p className="text-sm text-fg-muted">{t("auth.subtitle")}</p>
          </div>

        <Card>
          <form onSubmit={submit} className="space-y-4" noValidate>
            {logoutError && (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-warn/40 bg-warn-soft/60 p-3 text-[13px] text-fg">
                <Icon name="alert" className="mt-0.5 size-4 shrink-0 text-warn" />
                <span>{t("auth.logoutWarning")}</span>
              </div>
            )}
            <Field id="login-email" label={t("auth.identifier")}>
              <input
                id="login-email"
                type="text"
                autoFocus
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={lang === "en" ? "dealer@example.com or 10001" : "bayi@ornek.com veya 10001"}
                className={inputCls}
              />
            </Field>
            <Field id="login-password" label={t("auth.password")}>
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                required
                value={password}
                onChange={setPassword}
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
              <div role="alert" className="space-y-1.5 rounded-lg bg-err-soft p-3 text-[13px] text-err">
                <p className="flex items-start gap-2 font-medium">
                  <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
                  <span>{errorText(t, error)}</span>
                </p>
                {errCode === "PASSWORD_NOT_SET" && (
                  <p className="pl-6 text-xs text-fg-muted">
                    Çözüm: Yönetici hesabınızla giriş yapıp <strong>Ayarlar → Bayi &amp; Şifre Yönetimi</strong> bölümünden bu hesaba şifre atayın.
                  </p>
                )}
                {(errCode === "INVALID_CREDENTIALS" || errCode === "WRONG_PASSWORD") && (
                  <p className="pl-6 text-xs text-fg-muted">
                    İpucu: Göz simgesine basarak şifreyi kontrol edin. Unuttuysanız yöneticiden sıfırlama isteyin.
                  </p>
                )}
                {errCode === "TOO_MANY_ATTEMPTS" && (
                  <p className="pl-6 text-xs text-fg-muted">
                    Güvenlik için giriş geçici olarak durduruldu. 15 dakika sonra tekrar deneyin.
                  </p>
                )}
              </div>
            )}

            <label className="flex cursor-pointer items-center gap-2 text-xs text-fg-muted">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="size-3.5 accent-accent"
              />
              <span>{t("auth.rememberMe")}</span>
            </label>

            <Button type="submit" variant="primary" className="w-full" disabled={busy} aria-busy={busy}>
              {busy ? t("auth.submitting") : t("auth.submit")}
            </Button>
            <div className="flex items-center justify-between pt-1 text-xs">
              <Link href="/forgot-password" className="text-fg-muted hover:text-accent hover:underline">
                {t("auth.forgotPassword")}
              </Link>
              <span className="inline-flex items-center gap-1 text-fg-subtle">
                <Icon name="lock" className="size-3.5" />
                256-bit SSL
              </span>
            </div>
          </form>
        </Card>

        <p className="text-center text-sm text-fg-muted">
          {t("auth.noAccount")}{" "}
          <Link href="/register" className="font-medium text-accent hover:underline">
            {t("auth.registerLink")}
          </Link>
        </p>

          {IS_DEV && (
            <div className="rounded-lg border border-dashed border-line-strong bg-surface p-3 text-xs text-fg-muted">
              <p className="mb-1 font-semibold text-fg">{t("auth.devTitle")}</p>
              <p className="font-mono">Bayi: test-bayi@panel.local / bayi1234</p>
              <p className="font-mono">Admin: admin@panel.local / admin1234</p>
            </div>
          )}

          {(SUPPORT_PHONE || SUPPORT_WHATSAPP) && (
            <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5 text-xs lg:justify-start">
              <span className="font-medium text-fg-muted">
                {lang === "en" ? "Support:" : "Destek:"}
              </span>
              {SUPPORT_PHONE && (
                <a
                  href={`tel:${SUPPORT_PHONE.replace(/[^\d+]/g, "")}`}
                  className="inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1 font-medium hover:bg-surface-2"
                >
                  <Icon name="phone" className="size-3.5 text-accent" />
                  <span>{SUPPORT_PHONE}</span>
                </a>
              )}
              {SUPPORT_WHATSAPP && (
                <a
                  href={`https://wa.me/${SUPPORT_WHATSAPP}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md bg-ok-soft px-2.5 py-1 font-medium text-ok hover:opacity-90"
                >
                  <span>WhatsApp</span>
                </a>
              )}
            </div>
          )}
        </div>

        {/* Masaüstü 2 sütunlu tanıtım paneli (mobilde gizli) */}
        <aside className="hidden space-y-5 rounded-2xl border border-line bg-surface p-7 lg:block">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
              <Icon name="check" className="size-3.5" />
              {lang === "en" ? "Dealer Management Platform" : "Bayi Yönetim Paneli"}
            </span>
            <h2 className="text-2xl font-bold tracking-tight">
              {lang === "en"
                ? "Domestic, international & digital top-ups in one place"
                : "Yurtiçi, uluslararası ve dijital yüklemeler tek ekranda"}
            </h2>
            <p className="text-sm leading-relaxed text-fg-muted">
              {lang === "en"
                ? "Track your balance, transactions, operator packages, and reports from a single secure workspace."
                : "Bakiyenizi, canlı işlem aşamalarını, operatör paketlerini ve raporlarınızı tek güvenli panelden takip edin."}
            </p>
          </div>

          <ul className="space-y-3">
            <li className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
              <CategoryBadge category="tl" size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{lang === "en" ? "Domestic Top-Up" : "Yurtiçi TL & Paket"}</p>
                <p className="text-xs text-fg-muted">Turkcell · Vodafone · Türk Telekom</p>
              </div>
              <div className="flex items-center gap-1">
                <BrandMark name="Turkcell" size="xs" />
                <BrandMark name="Vodafone" size="xs" />
                <BrandMark name="Türk Telekom" size="xs" />
              </div>
            </li>
            <li className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
              <CategoryBadge category="data" size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{lang === "en" ? "International Packages" : "Uluslararası Yükleme"}</p>
                <p className="text-xs text-fg-muted">{lang === "en" ? "Multi-country mobile credit & data" : "Çoklu ülke hat ve internet paketleri"}</p>
              </div>
              <div className="flex items-center gap-1">
                <Flag code="PK" />
                <Flag code="AF" />
                <Flag code="AZ" />
                <Flag code="DE" />
              </div>
            </li>
            <li className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
              <CategoryBadge category="epin" size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{lang === "en" ? "Digital / E-Pin" : "Dijital / E-Pin"}</p>
                <p className="text-xs text-fg-muted">PUBG UC · TikTok Coin · Imo</p>
              </div>
              <div className="flex items-center gap-1">
                <BrandMark name="PUBG" size="xs" />
                <BrandMark name="TikTok" size="xs" />
                <BrandMark name="Imo" size="xs" />
              </div>
            </li>
          </ul>

          {stats.data && (
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-xl border border-line bg-surface-2 p-3 text-center">
                <p className="num text-xl font-bold text-accent">{stats.data.activePackages}</p>
                <p className="text-[11px] text-fg-muted">{t("pub.statPackages")}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2 p-3 text-center">
                <p className="num text-xl font-bold text-accent">{stats.data.operatorCount}</p>
                <p className="text-[11px] text-fg-muted">{t("pub.statOperators")}</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-2 p-3 text-center">
                <p className="num text-xl font-bold text-accent">{stats.data.countryCount}</p>
                <p className="text-[11px] text-fg-muted">{t("pub.statCountries")}</p>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 text-xs text-fg-muted">
            <span className="inline-flex items-center gap-1.5">
              <Icon name="lock" className="size-3.5 text-ok" />
              256-bit SSL
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="check" className="size-3.5 text-ok" />
              {lang === "en" ? "2FA (QR) Ready" : "2FA (QR) Destekli"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="activity" className="size-3.5 text-accent" />
              {lang === "en" ? "Live Status Tracking" : "Canlı İşlem Takibi"}
            </span>
          </div>
        </aside>
      </div>
    </main>
    </div>
  );
}
