"use client";

import { useCallback, useSyncExternalStore } from "react";

// Tarayıcı depolamasını (local/session) harici depo olarak okur: sunucuda/hidrasyonda varsayılan, sonra gerçek değer.
// Depolama kapalıysa değer bellekte tutulur (oturum boyunca çalışır). Efekt içinde setState gerekmez.
const mem = new Map<string, string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function useStored(kind: "local" | "session", key: string, fallback: string): [string, (v: string) => void] {
  const k = `${kind}:${key}`;
  const value = useSyncExternalStore(
    subscribe,
    () => {
      const m = mem.get(k);
      if (m !== undefined) return m;
      try {
        return (kind === "local" ? localStorage : sessionStorage).getItem(key) ?? fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback
  );
  const set = useCallback(
    (v: string) => {
      mem.set(k, v);
      try {
        (kind === "local" ? localStorage : sessionStorage).setItem(key, v);
      } catch {
        /* yok say: bellek değeri geçerli */
      }
      emit();
    },
    [k, kind, key]
  );
  return [value, set];
}

// Sistem koyu tema tercihi (matchMedia) için aynı desen.
export function useSystemDark(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false
  );
}
