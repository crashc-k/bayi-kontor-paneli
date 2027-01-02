"use client";

import { useState } from "react";
import { usePrefs } from "@/components/providers/Prefs";
import { Card, cx, ErrorState, Loading } from "@/components/ui/primitives";
import { api, type DealerApplicationItem } from "@/lib/api";
import { dateTime } from "@/lib/format";
import { useAsync } from "@/lib/useAsync";

const STATUS_LABEL: Record<DealerApplicationItem["status"], string> = {
  NEW: "Yeni",
  CONTACTED: "Arandı",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
};

const STATUS_CLS: Record<DealerApplicationItem["status"], string> = {
  NEW: "bg-info-soft text-info",
  CONTACTED: "bg-warn-soft text-warn",
  APPROVED: "bg-ok-soft text-ok",
  REJECTED: "bg-err-soft text-err",
};

export function DealerApplicationsCard({ enabled }: { enabled: boolean }) {
  const { lang } = usePrefs();
  const q = useAsync(() => (enabled ? api.adminDealerApplications() : Promise.resolve(null)), [enabled]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);

  if (!enabled) return null;

  const update = async (id: string, status: DealerApplicationItem["status"]) => {
    setBusyId(id);
    setErr(null);
    try {
      await api.updateDealerApplication({ id, status });
      q.reload();
    } catch (e) {
      setErr(e);
    } finally {
      setBusyId(null);
    }
  };

  const rows = q.data?.applications ?? [];

  return (
    <Card title="Bayilik Başvuruları" id="s-apps">
      <p className="mb-3 text-[13px] text-fg-muted">
        İletişim sayfasındaki bayilik formundan gelen başvurular.
      </p>
      {err !== null && (
        <div className="mb-3">
          <ErrorState error={err} />
        </div>
      )}
      {q.loading && !q.data ? (
        <Loading rows={3} />
      ) : q.error ? (
        <ErrorState error={q.error} onRetry={q.reload} />
      ) : rows.length === 0 ? (
        <p className="rounded-lg border border-line bg-surface-2 px-3 py-4 text-center text-sm text-fg-muted">
          Henüz bayilik başvurusu yok.
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((a) => (
            <li key={a.id} className="rounded-lg border border-line bg-surface-2 p-3 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {a.full_name}
                    {a.company_name ? <span className="font-normal text-fg-muted"> · {a.company_name}</span> : null}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {a.phone} · {a.email}
                    {a.city ? ` · ${a.city}` : ""}
                  </p>
                  <p className="text-[11px] text-fg-subtle">{dateTime(a.created_at, lang)}</p>
                </div>
                <span className={cx("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_CLS[a.status])}>
                  {STATUS_LABEL[a.status]}
                </span>
              </div>
              {a.message && <p className="mt-2 whitespace-pre-line rounded bg-surface px-2.5 py-1.5 text-xs text-fg-muted">{a.message}</p>}
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {(["NEW", "CONTACTED", "APPROVED", "REJECTED"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={busyId === a.id || a.status === st}
                    onClick={() => void update(a.id, st)}
                    className={cx(
                      "rounded-md border px-2 py-1 text-[11px] font-medium disabled:opacity-50",
                      a.status === st ? "border-accent bg-accent-soft text-accent" : "border-line bg-surface hover:bg-surface-2"
                    )}
                  >
                    {STATUS_LABEL[st]}
                  </button>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
