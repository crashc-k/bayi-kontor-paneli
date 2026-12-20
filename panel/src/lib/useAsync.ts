"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AsyncState<T> = { data: T | null; error: unknown; loading: boolean; reload: () => void };

function keyOf(deps: unknown[]): string {
  try {
    return JSON.stringify(deps);
  } catch {
    return deps.map(String).join("|");
  }
}

// Basit veri çekme kancası. Durum yalnız asenkron geri çağrılarda yazılır (efekt içinde eşzamanlı setState yok);
// "yükleniyor" = en son sonuç, geçerli (deps + reload) anahtarına ait değil. Eski sonuç yeni istek sürerken
// görünür kalır; yarışta yalnız son isteğin sonucu yazılır (cleanup ile).
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [tick, setTick] = useState(0);
  const [res, setRes] = useState<{ key: string; data: T | null; error: unknown } | null>(null);
  const fnRef = useRef(fn);
  const key = `${tick}:${keyOf(deps)}`;

  useEffect(() => {
    fnRef.current = fn;
  });

  useEffect(() => {
    let alive = true;
    fnRef.current().then(
      (d) => {
        if (alive) setRes({ key, data: d, error: null });
      },
      (e) => {
        if (alive) setRes((prev) => ({ key, data: prev?.data ?? null, error: e }));
      }
    );
    return () => {
      alive = false;
    };
  }, [key]);

  const reload = useCallback(() => setTick((x) => x + 1), []);
  const current = res?.key === key;
  return { data: res?.data ?? null, error: current ? res.error : null, loading: !current, reload };
}
