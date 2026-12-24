"use client";

import { useEffect, useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import type { DictKey } from "@/i18n/dict";
import { onNotice, type Notice } from "@/lib/nativeActions";

// Android uygulamasında indirme/yazdırma sonucu. Tarayıcıda hiç bildirim gelmez.
export function NativeNotice() {
  const { t } = usePrefs();
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => onNotice(setNotice), []);

  useEffect(() => {
    if (!notice || notice.kind === "preparing" || notice.kind === "error") return;
    const timer = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <div role="status" aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4">
      {notice && (
        <div
          className={`pointer-events-auto flex max-w-md items-start gap-3 rounded-lg border bg-surface px-4 py-3 text-sm shadow-lg ${notice.kind === "error" ? "border-err text-err" : "border-line-strong"}`}
        >
          <p>{t((notice.kind === "error" ? `native.error.${notice.error}` : `native.${notice.kind}`) as DictKey)}</p>
          <button type="button" onClick={() => setNotice(null)} aria-label={t("common.close")} className="rounded p-0.5 text-fg-muted">
            <Icon name="close" className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
