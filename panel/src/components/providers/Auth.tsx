"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { SummaryProvider } from "@/components/providers/Summary";
import { AppShell } from "@/components/shell/AppShell";
import { api, ApiFailure, type AuthUser } from "@/lib/api";

type AuthCtx = {
  user: AuthUser | null;
  loading: boolean;
  loggingOut: boolean;
  setUser: (u: AuthUser | null) => void;
  logout: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

const PUBLIC_SITE_PATHS = new Set(["/", "/paketler", "/hakkimizda", "/iletisim"]);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checked, setChecked] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const isLogin = pathname === "/login";
  const isRegister = pathname === "/register";
  const isForgot = pathname === "/forgot-password";
  const isReset = pathname === "/reset-password";
  const isPublicAuth = isLogin || isRegister || isForgot || isReset;
  const isPublicSite = PUBLIC_SITE_PATHS.has(pathname);
  const isChangePassword = pathname === "/change-password";

  useEffect(() => {
    let alive = true;
    api
      .me()
      .then((r) => {
        if (!alive) return;
        setUser(r.user);
        setChecked(true);
      })
      .catch((e) => {
        if (!alive) return;
        if (e instanceof ApiFailure && e.status === 401) setUser(null);
        setChecked(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!checked) return;
    if (!user && !isPublicAuth && !isPublicSite) router.replace("/login");
    if (user && user.mustChangePassword && !isChangePassword && !isPublicSite) router.replace("/change-password");
    if (user && !user.mustChangePassword && isPublicAuth) router.replace("/");
    if (user && user.mustChangePassword && isPublicAuth) router.replace("/change-password");
  }, [checked, user, isPublicAuth, isPublicSite, isChangePassword, router]);

  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    let serverFailed = false;
    try {
      await api.logout();
    } catch {
      serverFailed = true;
    } finally {
      try {
        window.sessionStorage.removeItem("bk_demoMode");
      } catch {
        /* ignore */
      }
      setUser(null);
      setLoggingOut(false);
      router.replace(serverFailed ? "/login?logoutError=1" : "/login");
    }
  };

  if (isPublicAuth || (isChangePassword && user)) {
    return (
      <Ctx.Provider value={{ user, loading: !checked, loggingOut, setUser, logout }}>
        {children}
      </Ctx.Provider>
    );
  }

  // Halka açık vitrin sayfaları (/paketler, /hakkimizda, /iletisim) ve oturumsuz "/"
  if (isPublicSite && (!checked || !user || pathname !== "/")) {
    return (
      <Ctx.Provider value={{ user, loading: !checked, loggingOut, setUser, logout }}>
        {children}
      </Ctx.Provider>
    );
  }

  if (!checked || !user) {
    return (
      <Ctx.Provider value={{ user, loading: true, loggingOut, setUser, logout }}>
        <div className="grid min-h-dvh place-items-center bg-bg text-sm text-fg-muted">
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-accent border-r-transparent" />
            <span>Oturum kontrol ediliyor…</span>
          </div>
        </div>
      </Ctx.Provider>
    );
  }

  return (
    <Ctx.Provider value={{ user, loading: false, loggingOut, setUser, logout }}>
      <SummaryProvider key={user.id}>
        <AppShell>{children}</AppShell>
      </SummaryProvider>
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth: AuthProvider yok");
  return c;
}
