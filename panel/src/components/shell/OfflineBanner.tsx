"use client";

import { useSyncExternalStore } from "react";
import { Icon } from "@/components/ui/Icon";

function subscribe(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

function getOnline() {
  return typeof navigator === "undefined" ? true : navigator.onLine;
}

export function OfflineBanner() {
  const online = useSyncExternalStore(subscribe, getOnline, () => true);
  if (online) return null;
  return (
    <div
      role="alert"
      className="no-print flex items-center justify-center gap-2 border-b border-warn/50 bg-warn-soft px-4 py-2 text-center text-xs font-medium text-fg"
    >
      <Icon name="alert" className="size-4 text-warn" />
      <span>İnternet bağlantısı kesildi. Çift işlem olmaması için bağlantı dönene kadar yeni yükleme göndermeyin.</span>
    </div>
  );
}
