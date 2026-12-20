"use client";

import { usePrefs } from "@/components/providers/Prefs";
import { StatusBadge } from "@/components/ui/primitives";
import type { Tx } from "@/lib/api";
import { dateTime, formatPhone, money } from "@/lib/format";

// İşlem listesi: sm ve üstünde tablo, telefonda kart listesi. onOpen verilirse satır ayrıntı açar
// (klavye: satırdaki numara düğmesi).
export function TxTable({ rows, onOpen, caption }: { rows: Tx[]; onOpen?: (tx: Tx) => void; caption: string }) {
  const { t, lang } = usePrefs();
  return (
    <>
      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line text-left text-xs font-medium uppercase tracking-wide text-fg-subtle">
              <th scope="col" className="px-4 py-2.5 font-medium">{t("tx.col.date")}</th>
              <th scope="col" className="px-4 py-2.5 font-medium">{t("tx.col.phone")}</th>
              <th scope="col" className="px-4 py-2.5 font-medium">{t("tx.col.package")}</th>
              <th scope="col" className="px-4 py-2.5 font-medium">{t("tx.col.status")}</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">{t("tx.col.amount")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                onClick={onOpen ? () => onOpen(r) : undefined}
                className={`border-b border-line last:border-0 ${onOpen ? "cursor-pointer hover:bg-surface-2" : ""}`}
              >
                <td className="num whitespace-nowrap px-4 py-2.5 text-fg-muted">{dateTime(r.created_at, lang)}</td>
                <td className="num whitespace-nowrap px-4 py-2.5 font-medium">
                  {onOpen ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(r);
                      }}
                      aria-label={t("tx.openDetail", { phone: formatPhone(r.target_phone) })}
                      className="rounded hover:underline"
                    >
                      {formatPhone(r.target_phone)}
                    </button>
                  ) : (
                    formatPhone(r.target_phone)
                  )}
                </td>
                <td className="max-w-[260px] truncate px-4 py-2.5">{r.package_title ?? "—"}</td>
                <td className="px-4 py-2.5"><StatusBadge status={r.status} /></td>
                <td className="num whitespace-nowrap px-4 py-2.5 text-right font-medium">{money(r.amount, lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="divide-y divide-line sm:hidden" aria-label={caption}>
        {rows.map((r) => {
          const body = (
            <>
              <div className="flex items-center justify-between gap-3">
                <span className="num font-medium">{formatPhone(r.target_phone)}</span>
                <span className="num font-semibold">{money(r.amount, lang)}</span>
              </div>
              <div className="mt-1 truncate text-[13px] text-fg-muted">{r.package_title ?? "—"}</div>
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <StatusBadge status={r.status} />
                <span className="num text-xs text-fg-subtle">{dateTime(r.created_at, lang)}</span>
              </div>
            </>
          );
          return (
            <li key={r.id}>
              {onOpen ? (
                <button type="button" onClick={() => onOpen(r)} className="block w-full px-4 py-3 text-left hover:bg-surface-2">
                  {body}
                </button>
              ) : (
                <div className="px-4 py-3">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
