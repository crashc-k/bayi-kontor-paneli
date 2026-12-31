"use client";

import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { StatusBadge } from "@/components/ui/primitives";
import type { Tx } from "@/lib/api";
import { dateTime, formatPhone, money } from "@/lib/format";

function rowTint(status: Tx["status"]): string {
  if (status === "SUCCESS") return "bg-ok-soft/20";
  if (status === "FAILED") return "bg-err-soft/20";
  return "bg-warn-soft/20";
}

// İşlem listesi: sm ve üstünde tablo, telefonda kart listesi. onOpen verilirse satır ayrıntı açar
// (klavye: satırdaki numara düğmesi).
export function TxTable({
  rows,
  onOpen,
  caption,
  compact = false,
}: {
  rows: Tx[];
  onOpen?: (tx: Tx) => void;
  caption: string;
  compact?: boolean;
}) {
  const { t, lang } = usePrefs();
  const cell = compact ? "px-3 py-2" : "px-4 py-2.5";
  return (
    <>
      <div className="hidden overflow-x-auto sm:block">
        <table className={`w-full ${compact ? "text-[13px]" : "text-sm"}`}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line text-left text-xs font-medium uppercase tracking-wide text-fg-subtle">
              <th scope="col" className={`${cell} font-medium`}>{t("tx.col.date")}</th>
              <th scope="col" className={`${cell} font-medium`}>{t("tx.col.phone")}</th>
              <th scope="col" className={`${cell} font-medium`}>{t("tx.col.package")}</th>
              <th scope="col" className={`${cell} font-medium`}>{t("tx.col.status")}</th>
              <th scope="col" className={`${cell} text-right font-medium`}>{t("tx.col.amount")}</th>
              {onOpen && <th scope="col" className={`${cell} text-right font-medium`}><span className="sr-only">Makbuz</span></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.id}
                onClick={onOpen ? () => onOpen(r) : undefined}
                className={`border-b border-line last:border-0 ${rowTint(r.status)} ${onOpen ? "cursor-pointer hover:bg-surface-2" : ""}`}
              >
                <td className={`num whitespace-nowrap ${cell} text-fg-muted`}>{dateTime(r.created_at, lang)}</td>
                <td className={`num whitespace-nowrap ${cell} font-medium`}>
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
                <td className={`${compact ? "max-w-[160px]" : "max-w-[260px]"} truncate ${cell}`}>{r.package_title ?? "—"}</td>
                <td className={cell}><StatusBadge status={r.status} /></td>
                <td className={`num whitespace-nowrap ${cell} text-right font-medium`}>{money(r.amount, lang)}</td>
                {onOpen && (
                  <td className={`${cell} text-right`}>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpen(r);
                      }}
                      title={lang === "en" ? "Receipt / Details" : "Makbuz / Ayrıntı"}
                      aria-label={lang === "en" ? "Receipt / Details" : "Makbuz / Ayrıntı"}
                      className="inline-flex size-7 items-center justify-center rounded-md border border-line bg-surface text-fg-muted hover:border-accent hover:text-accent"
                    >
                      <Icon name="print" className="size-3.5" />
                    </button>
                  </td>
                )}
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
