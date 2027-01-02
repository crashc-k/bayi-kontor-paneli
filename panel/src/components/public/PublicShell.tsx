"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/components/providers/Auth";
import { usePrefs } from "@/components/providers/Prefs";
import { SupportBar } from "@/components/shell/SupportBar";
import { Icon } from "@/components/ui/Icon";
import { LangSwitcher } from "@/components/ui/LangSwitcher";
import { cx } from "@/components/ui/primitives";

const NAV_LINKS = [
  { href: "/", key: "pub.home" as const },
  { href: "/paketler", key: "pub.packages" as const },
  { href: "/hakkimizda", key: "pub.about" as const },
  { href: "/iletisim", key: "pub.contact" as const },
];

export function PublicShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { t, resolvedTheme, setTheme } = usePrefs();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <div className="flex min-h-dvh flex-col bg-bg text-fg">
      <SupportBar />
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-3 px-4 sm:px-6">
          <Link href="/" className="flex shrink-0 items-center gap-2">
            <span aria-hidden="true" className="grid size-8 place-items-center rounded-md bg-accent text-[13px] font-bold text-accent-fg">
              BK
            </span>
            <span className="text-sm font-semibold">{t("app.name")}</span>
          </Link>

          <nav aria-label={t("nav.main")} className="ms-4 hidden items-center gap-1 md:flex">
            {NAV_LINKS.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={cx(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  isActive(n.href) ? "bg-accent-soft text-accent" : "text-fg-muted hover:bg-surface-2 hover:text-fg"
                )}
              >
                {t(n.key)}
              </Link>
            ))}
          </nav>

          <div className="ms-auto flex items-center gap-1.5 sm:gap-2">
            <LangSwitcher className="hidden sm:inline-flex" />
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              aria-label={t("top.theme")}
              className="grid size-8 place-items-center rounded-lg border border-line bg-surface text-fg-muted hover:bg-surface-2 hover:text-fg"
            >
              <Icon name={resolvedTheme === "dark" ? "sun" : "moon"} className="size-4" />
            </button>

            {user ? (
              <Link
                href="/"
                className="inline-flex h-8 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-accent-fg hover:opacity-90"
              >
                {t("pub.goPanel")}
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="hidden h-8 items-center rounded-lg border border-line px-3 text-xs font-medium hover:bg-surface-2 sm:inline-flex"
                >
                  {t("pub.demoAccount")}
                </Link>
                <Link
                  href="/login"
                  className="inline-flex h-8 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-accent-fg hover:opacity-90"
                >
                  {t("pub.dealerLogin")}
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label={menuOpen ? t("nav.close") : t("nav.open")}
              className="grid size-8 place-items-center rounded-lg border border-line text-fg-muted hover:bg-surface-2 md:hidden"
            >
              <Icon name={menuOpen ? "close" : "menu"} className="size-4" />
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="border-t border-line bg-surface px-4 py-3 md:hidden">
            <nav className="flex flex-col gap-1">
              {NAV_LINKS.map((n) => (
                <Link
                  key={n.href}
                  href={n.href}
                  onClick={() => setMenuOpen(false)}
                  className={cx(
                    "rounded-lg px-3 py-2 text-sm font-medium",
                    isActive(n.href) ? "bg-accent-soft text-accent" : "text-fg-muted hover:bg-surface-2 hover:text-fg"
                  )}
                >
                  {t(n.key)}
                </Link>
              ))}
              {!user && (
                <Link
                  href="/register"
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-accent hover:bg-accent-soft/50"
                >
                  {t("pub.demoAccount")}
                </Link>
              )}
              <div className="pt-2 sm:hidden">
                <LangSwitcher />
              </div>
            </nav>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-8 sm:px-6 sm:py-10">{children}</main>

      <footer className="border-t border-line bg-surface py-6 text-xs text-fg-muted">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 sm:px-6">
          <p>
            © {new Date().getFullYear()} {t("app.name")} — {t("app.tagline")}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/paketler" className="hover:text-fg">{t("pub.packages")}</Link>
            <Link href="/hakkimizda" className="hover:text-fg">{t("pub.about")}</Link>
            <Link href="/iletisim" className="hover:text-fg">{t("pub.contact")}</Link>
            <Link href="/login" className="hover:text-fg">{t("pub.dealerLogin")}</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
