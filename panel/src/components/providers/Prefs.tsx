"use client";

import { createContext, useCallback, useContext, useEffect, useMemo } from "react";
import { dictionaries, isRtl, LANGS, type DictKey, type Lang } from "@/i18n/dict";
import { setDemoMode as storeDemoMode, type DemoMode } from "@/lib/api";
import { useStored, useSystemDark } from "@/lib/useStored";

export type ThemePref = "system" | "light" | "dark";

type Prefs = {
  lang: Lang;
  dir: "ltr" | "rtl";
  setLang: (l: Lang) => void;
  theme: ThemePref;
  resolvedTheme: "light" | "dark";
  setTheme: (t: ThemePref) => void;
  demoMode: DemoMode;
  setDemoMode: (m: DemoMode) => void;
  t: (key: DictKey, vars?: Record<string, string | number>) => string;
};

const Ctx = createContext<Prefs | null>(null);

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  // Tercihler harici depodan (localStorage/sessionStorage) okunur: ilk boyamada varsayılan, sonra kayıtlı değer.
  const [langRaw, setLangRaw] = useStored("local", "lang", "tr");
  const [themeRaw, setThemeRaw] = useStored("local", "theme", "system");
  const [demoRaw, setDemoRaw] = useStored("session", "demoMode", "SUCCESS");
  const sysDark = useSystemDark();

  const lang: Lang = (LANGS as readonly string[]).includes(langRaw) ? (langRaw as Lang) : "tr";
  const dir: "ltr" | "rtl" = isRtl(lang) ? "rtl" : "ltr";
  const theme: ThemePref = themeRaw === "light" || themeRaw === "dark" ? themeRaw : "system";
  const demoMode: DemoMode = demoRaw === "FORCE_FAIL" || demoRaw === "FORCE_TIMEOUT" ? demoRaw : "SUCCESS";

  // API katmanına geçerli demo modunu bildir (harici sistem eşitlemesi; setState yok).
  useEffect(() => {
    storeDemoMode(demoMode);
  }, [demoMode]);

  const resolvedTheme: "light" | "dark" = theme === "system" ? (sysDark ? "dark" : "light") : theme;

  useEffect(() => {
    document.documentElement.classList.toggle("dark", resolvedTheme === "dark");
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  const setLang = setLangRaw;
  const setTheme = setThemeRaw;
  const setDemoMode = setDemoRaw;

  const t = useCallback(
    (key: DictKey, vars?: Record<string, string | number>) => {
      const fallback = lang === "ar" || lang === "fa" ? dictionaries.en[key] : dictionaries.tr[key];
      let s: string = dictionaries[lang]?.[key] ?? fallback ?? dictionaries.tr[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      return s;
    },
    [lang]
  );

  const value = useMemo(
    () => ({ lang, dir, setLang, theme, resolvedTheme, setTheme, demoMode, setDemoMode, t }),
    [lang, dir, setLang, theme, resolvedTheme, setTheme, demoMode, setDemoMode, t]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrefs() {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePrefs: PrefsProvider yok");
  return c;
}

export function useT() {
  return usePrefs().t;
}
