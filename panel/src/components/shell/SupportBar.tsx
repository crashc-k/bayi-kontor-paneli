"use client";

import Link from "next/link";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";

const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() || "";
const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "";
const SUPPORT_WHATSAPP = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.replace(/\D/g, "") || "";

export function SupportBar() {
  const { t } = usePrefs();
  const hasAny = Boolean(SUPPORT_PHONE || SUPPORT_EMAIL || SUPPORT_WHATSAPP);

  return (
    <div className="no-print border-b border-line bg-surface-2 text-[11px] text-fg-muted">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-1.5 sm:px-5">
        <span className="inline-flex items-center gap-1.5 font-medium text-fg">
          <Icon name="check" className="size-3.5 text-ok" />
          <span>{t("pub.support")}: 7/24</span>
        </span>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {SUPPORT_PHONE && (
            <a
              href={`tel:${SUPPORT_PHONE.replace(/[^\d+]/g, "")}`}
              className="inline-flex items-center gap-1 hover:text-fg"
            >
              <Icon name="phone" className="size-3 text-accent" />
              <span dir="ltr">{SUPPORT_PHONE}</span>
            </a>
          )}
          {SUPPORT_EMAIL && (
            <a href={`mailto:${SUPPORT_EMAIL}`} className="inline-flex items-center gap-1 hover:text-fg">
              <span dir="ltr">{SUPPORT_EMAIL}</span>
            </a>
          )}
          {SUPPORT_WHATSAPP && (
            <a
              href={`https://wa.me/${SUPPORT_WHATSAPP}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded bg-ok-soft px-1.5 py-0.5 font-medium text-ok hover:opacity-90"
            >
              WhatsApp
            </a>
          )}
          {!hasAny && (
            <Link href="/iletisim" className="font-medium text-accent hover:underline">
              {t("pub.contact")} →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
