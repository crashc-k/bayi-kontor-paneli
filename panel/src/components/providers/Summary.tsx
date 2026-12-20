"use client";

import { createContext, useContext } from "react";
import { api, type Dashboard } from "@/lib/api";
import { useAsync, type AsyncState } from "@/lib/useAsync";

// Bakiye/özet verisi tek yerden: üst çubuk, genel bakış ve onay modalı aynı kaynağı okur.
// Yükleme ya da havale bildirimi sonrası reload() çağrılır (karşı parça).
const Ctx = createContext<AsyncState<Dashboard> | null>(null);

export function SummaryProvider({ children }: { children: React.ReactNode }) {
  const state = useAsync(() => api.dashboard(), []);
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useSummary() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSummary: SummaryProvider yok");
  return c;
}
