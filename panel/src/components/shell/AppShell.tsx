"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { useSummary } from "@/components/providers/Summary";
import { OfflineBanner } from "@/components/shell/OfflineBanner";
import { SupportBar } from "@/components/shell/SupportBar";
import { Icon, type IconName } from "@/components/ui/Icon";
import { LangSwitcher } from "@/components/ui/LangSwitcher";
import { cx, Skeleton } from "@/components/ui/primitives";
import type { DictKey } from "@/i18n/dict";
import { IS_DEV, type DemoMode } from "@/lib/api";
import { money } from "@/lib/format";
import { useStored } from "@/lib/useStored";

const NAV: { href: string; label: DictKey; icon: IconName }[] = [
  { href: "/", label: "nav.dashboard", icon: "home" },
  { href: "/domestic", label: "nav.domestic", icon: "phone" },
  { href: "/international", label: "nav.international", icon: "globe" },
  { href: "/digital", label: "nav.digital", icon: "gamepad" },
  { href: "/transactions", label: "nav.transactions", icon: "list" },
  { href: "/status", label: "nav.status", icon: "activity" },
  { href: "/wallet", label: "nav.wallet", icon: "wallet" },
  { href: "/reports", label: "nav.reports", icon: "barChart" },
  { href: "/settings", label: "nav.settings", icon: "settings" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout, loggingOut } = useAuth();
  const isViewer = user?.role === "VIEWER";
  const { t } = usePrefs();
  const roleLabel = user?.role === "ADMIN" ? "Yönetici" : user?.role === "VIEWER" ? "İzleyici" : "Bayi";
  const pathname = usePathname();
  const [sidebarPref, setSidebarPref] = useStored("local", "sidebar", "open");
  const collapsed = sidebarPref === "collapsed";
  // Mobil menü açıldığı sayfa yolunu tutar; sayfa değişince otomatik kapanır (efekt içinde setState yok).
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const mobileOpen = openedAt === pathname;
  const setMobileOpen = (v: boolean) => setOpenedAt(v ? pathname : null);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenedAt(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  const toggleCollapse = () => setSidebarPref(collapsed ? "open" : "collapsed");

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  const navList = (compact: boolean) => (
    <ul className="space-y-1">
      {NAV.map((n) => (
        <li key={n.href}>
          <Link
            href={n.href}
            aria-current={isActive(n.href) ? "page" : undefined}
            title={compact ? t(n.label) : undefined}
            className={cx(
              "flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
              compact && "justify-center px-0",
              isActive(n.href) ? "bg-accent-soft text-accent" : "text-fg-muted hover:bg-surface-2 hover:text-fg"
            )}
          >
            <Icon name={n.icon} className="size-[18px]" />
            <span className={compact ? "sr-only" : ""}>{t(n.label)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );

  const brand = (compact: boolean, border = true) => (
    <div className={cx("flex h-14 items-center gap-2.5 px-4", border && "border-b border-line", compact && "justify-center px-0")}>
      <span aria-hidden="true" className="grid size-8 place-items-center rounded-md bg-accent text-[13px] font-bold text-accent-fg">
        BK
      </span>
      {!compact && (
        <div className="leading-tight">
          <div className="text-sm font-semibold">{t("app.name")}</div>
          <div className="text-xs text-fg-subtle">{t("app.tagline")}</div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-fg">
        {t("nav.skip")}
      </a>

      {/* Masaüstü/tablet sidebar */}
      <aside
        className={cx(
          "no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-e border-line bg-surface md:flex",
          collapsed ? "w-16" : "w-60"
        )}
      >
        {brand(collapsed)}
        <nav aria-label={t("nav.main")} className="flex-1 overflow-y-auto p-2">
          {navList(collapsed)}
        </nav>
        {IS_DEV && !collapsed && !isViewer && <DemoSwitcher />}
        <div className="space-y-1 border-t border-line p-2">
          {user && !collapsed && (
            <div className="mb-1 rounded-lg bg-surface-2 px-2.5 py-2 text-xs">
              <p className="truncate font-semibold text-fg">{user.fullName}</p>
              <p className="truncate text-fg-muted">{roleLabel}</p>
            </div>
          )}
          {user && (
            <button
              type="button"
              onClick={() => void logout()}
              disabled={loggingOut}
              title={collapsed ? t("auth.logout") : undefined}
              className={cx(
                "flex h-9 w-full items-center gap-3 rounded-lg px-3 text-[13px] font-medium text-err hover:bg-err-soft disabled:opacity-50",
                collapsed && "justify-center px-0"
              )}
            >
              <Icon name="logout" className="size-4 shrink-0" />
              <span className={collapsed ? "sr-only" : ""}>{loggingOut ? "…" : t("auth.logout")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={toggleCollapse}
            aria-expanded={!collapsed}
            className={cx("flex h-9 w-full items-center gap-3 rounded-lg px-3 text-[13px] text-fg-muted hover:bg-surface-2", collapsed && "justify-center px-0")}
          >
            <Icon name={collapsed ? "chevronRight" : "chevronLeft"} />
            <span className={collapsed ? "sr-only" : ""}>{collapsed ? t("nav.expand") : t("nav.collapse")}</span>
          </button>
        </div>
      </aside>

      {/* Mobil çekmece */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-40 md:hidden">
          <button type="button" aria-label={t("nav.close")} className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 start-0 flex w-72 max-w-[85vw] flex-col border-e border-line bg-surface">
            <div className="flex items-center justify-between border-b border-line pr-2">
              {brand(false, false)}
              <button type="button" onClick={() => setMobileOpen(false)} className="rounded-md p-2 text-fg-muted hover:bg-surface-2" aria-label={t("nav.close")}>
                <Icon name="close" />
              </button>
            </div>
            <nav aria-label={t("nav.main")} className="flex-1 overflow-y-auto p-2">
              {navList(false)}
            </nav>
            {IS_DEV && !isViewer && <DemoSwitcher />}
            {user && (
              <div className="space-y-1.5 border-t border-line p-3">
                <div className="rounded-lg bg-surface-2 px-3 py-2 text-xs">
                  <p className="truncate font-semibold text-fg">{user.fullName}</p>
                  <p className="truncate text-fg-muted">{user.email} · {roleLabel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void logout();
                  }}
                  disabled={loggingOut}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-err/30 bg-err-soft/60 text-sm font-medium text-err hover:bg-err-soft disabled:opacity-50"
                >
                  <Icon name="logout" className="size-4" />
                  <span>{loggingOut ? "…" : t("auth.logout")}</span>
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <SupportBar />
        <TopBar onMenu={() => setMobileOpen(true)} />
        <OfflineBanner />
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-5 sm:px-6 sm:py-6">
          {isViewer && (
            <div
              role="note"
              className="no-print mb-4 flex items-start gap-2.5 rounded-lg border border-warn/40 bg-warn-soft/50 px-3.5 py-2.5 text-[13px] text-fg"
            >
              <Icon name="lock" className="mt-0.5 size-4 shrink-0 text-warn" />
              <span>{t("viewer.banner")}</span>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}

function TopBar({ onMenu }: { onMenu: () => void }) {
  const { user, logout, loggingOut } = useAuth();
  const { t, lang, resolvedTheme, setTheme } = usePrefs();
  const summary = useSummary();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setNotifOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [notifOpen]);

  const pending = summary.data?.pendingCount ?? 0;

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const v = q.replace(/[^\d+]/g, "");
    router.push(v ? `/transactions?phone=${encodeURIComponent(v)}` : "/transactions");
  };

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-3 sm:gap-3 sm:px-5">
      <button type="button" onClick={onMenu} className="rounded-md p-2 text-fg-muted hover:bg-surface-2 md:hidden" aria-label={t("nav.open")}>
        <Icon name="menu" className="size-5" />
      </button>

      <form role="search" onSubmit={onSearch} className="relative min-w-0 flex-1 sm:max-w-sm">
        <label htmlFor="global-search" className="sr-only">
          {t("top.search")}
        </label>
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" />
        <input
          id="global-search"
          type="search"
          inputMode="tel"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("top.searchPlaceholder")}
          className="h-9 w-full rounded-lg border border-line bg-surface-2 pl-9 pr-3 text-sm placeholder:text-fg-subtle"
        />
      </form>

      <div className="ms-auto flex items-center gap-1 sm:gap-2">
        <Link
          href="/wallet"
          className="flex flex-col items-end rounded-lg px-2 py-1 leading-tight hover:bg-surface-2"
          aria-label={`${t("top.balance")}: ${summary.data ? money(summary.data.balance, lang) : t("common.loading")}`}
        >
          <span className="hidden text-[11px] font-medium uppercase tracking-wide text-fg-subtle sm:block">{t("top.balance")}</span>
          {summary.data ? (
            <span className="num text-sm font-semibold sm:text-[15px]">{money(summary.data.balance, lang)}</span>
          ) : summary.error ? (
            <span className="text-sm text-err">—</span>
          ) : (
            <Skeleton className="h-4 w-20" />
          )}
        </Link>

        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            aria-expanded={notifOpen}
            aria-haspopup="true"
            aria-label={pending > 0 ? `${t("top.notifications")}: ${t("top.notifPending", { n: pending })}` : t("top.notifications")}
            className="relative rounded-md p-2 text-fg-muted hover:bg-surface-2"
          >
            <Icon name="bell" className="size-5" />
            {pending > 0 && (
              <span className="num absolute right-0.5 top-0.5 grid min-w-4 place-items-center rounded-full bg-warn px-1 text-[10px] font-bold leading-4 text-surface">
                {pending}
              </span>
            )}
          </button>
          {notifOpen && (
            <div className="absolute right-0 top-11 w-72 rounded-lg border border-line bg-surface p-3 shadow-sm">
              <p className="mb-2 text-[13px] font-semibold">{t("top.notifications")}</p>
              {pending > 0 ? (
                <div className="space-y-2">
                  <p className="flex items-start gap-2 text-sm">
                    <Icon name="clock" className="mt-0.5 size-4 text-warn" />
                    <span>
                      <span className="font-medium">{t("top.notifPending", { n: pending })}</span>
                      <span className="block text-[13px] text-fg-muted">{t("top.notifPendingHint")}</span>
                    </span>
                  </p>
                  <Link href="/transactions?status=PROCESSING" onClick={() => setNotifOpen(false)} className="block text-[13px] font-medium text-accent hover:underline">
                    {t("top.notifView")}
                  </Link>
                </div>
              ) : (
                <p className="text-sm text-fg-muted">{t("top.notifEmpty")}</p>
              )}
            </div>
          )}
        </div>

        <LangSwitcher className="hidden sm:inline-flex" />
        <button
          type="button"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          className="rounded-md p-2 text-fg-muted hover:bg-surface-2"
          aria-label={`${t("top.theme")} (${resolvedTheme === "dark" ? t("top.themeLight") : t("top.themeDark")})`}
        >
          <Icon name={resolvedTheme === "dark" ? "sun" : "moon"} className="size-5" />
        </button>

        {user && (
          <button
            type="button"
            onClick={() => void logout()}
            disabled={loggingOut}
            title={`${user.fullName} (${user.role}) — ${t("auth.logout")}`}
            aria-label={t("auth.logout")}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs font-medium text-fg-muted hover:border-err/40 hover:bg-err-soft hover:text-err disabled:opacity-50"
          >
            <Icon name="logout" className="size-4" />
            <span className="hidden sm:inline">{loggingOut ? "…" : t("auth.logout")}</span>
          </button>
        )}
      </div>
    </header>
  );
}

function DemoSwitcher() {
  const { t, demoMode, setDemoMode } = usePrefs();
  const modes: DemoMode[] = ["SUCCESS", "FORCE_FAIL", "FORCE_TIMEOUT"];
  return (
    <fieldset className="mx-2 mb-2 rounded-lg border border-dashed border-warn/60 p-2.5">
      <legend className="px-1 text-[11px] font-semibold uppercase tracking-wide text-warn">{t("demo.label")}</legend>
      <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t("demo.label")}>
        {modes.map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={demoMode === m}
            onClick={() => setDemoMode(m)}
            className={cx(
              "flex-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium",
              demoMode === m ? "bg-warn text-surface" : "text-fg-muted hover:bg-surface-2"
            )}
          >
            {t(`demo.${m}` as DictKey)}
          </button>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-fg-subtle">{t("demo.hint")}</p>
    </fieldset>
  );
}
