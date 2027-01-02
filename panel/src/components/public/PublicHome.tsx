"use client";

import Link from "next/link";
import { usePrefs } from "@/components/providers/Prefs";
import { Flag } from "@/components/ui/Flag";
import { Icon } from "@/components/ui/Icon";
import { BrandMark, CategoryBadge } from "@/components/ui/Visuals";
import { api } from "@/lib/api";
import { useAsync } from "@/lib/useAsync";

export function PublicHome() {
  const { t, lang } = usePrefs();
  const isEn = lang === "en" || lang === "ar" || lang === "fa";
  const stats = useAsync(() => api.publicStats(), []);

  return (
    <div className="space-y-12">
      {/* Hero */}
      <section className="grid items-center gap-8 rounded-2xl border border-line bg-surface p-6 sm:p-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <div className="space-y-5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-semibold text-accent">
            <Icon name="check" className="size-3.5" />
            {isEn ? "Multi-Operator Dealer Platform" : "Çoklu Operatör Bayi Platformu"}
          </span>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            {isEn
              ? "Domestic, international & digital top-ups from one balance"
              : "Yurtiçi kontör, uluslararası yükleme ve dijital E-Pin tek bakiyede"}
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-fg-muted sm:text-base">
            {isEn
              ? "Manage operator packages, live transaction status, bank transfer notices, and accounting reports in a fast, secure dealer panel."
              : "Operatör paketlerini, canlı işlem aşamalarını, havale bildirimlerini ve muhasebe raporlarını hızlı ve güvenli bayi panelinden yönetin."}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-semibold text-accent-fg hover:opacity-90"
            >
              {t("pub.dealerLogin")}
              <Icon name="chevronRight" className="size-4" />
            </Link>
            <Link
              href="/paketler"
              className="inline-flex h-11 items-center rounded-lg border border-line-strong bg-surface px-5 text-sm font-medium hover:bg-surface-2"
            >
              {t("pub.packages")}
            </Link>
            <Link
              href="/iletisim"
              className="inline-flex h-11 items-center rounded-lg border border-line px-5 text-sm font-medium text-fg-muted hover:bg-surface-2 hover:text-fg"
            >
              {isEn ? "Apply for Dealership" : "Bayilik Başvurusu"}
            </Link>
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-line bg-surface-2 p-5">
          {stats.data && (
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-line bg-surface p-3 text-center">
                <p className="num text-2xl font-bold text-accent">{stats.data.activePackages}</p>
                <p className="text-[11px] text-fg-muted">{t("pub.statPackages")}</p>
              </div>
              <div className="rounded-lg border border-line bg-surface p-3 text-center">
                <p className="num text-2xl font-bold text-accent">{stats.data.operatorCount}</p>
                <p className="text-[11px] text-fg-muted">{t("pub.statOperators")}</p>
              </div>
              <div className="rounded-lg border border-line bg-surface p-3 text-center">
                <p className="num text-2xl font-bold text-accent">{stats.data.countryCount}</p>
                <p className="text-[11px] text-fg-muted">{t("pub.statCountries")}</p>
              </div>
            </div>
          )}
          <div className="space-y-2 pt-1 text-xs text-fg-muted">
            <p className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5">
              <Icon name="lock" className="size-4 shrink-0 text-ok" />
              <span>{isEn ? "256-bit SSL, 2FA (QR) & server-side ledger protection" : "256-bit SSL, 2FA (QR) ve çift kayıtlı defter koruması"}</span>
            </p>
            <p className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5">
              <Icon name="undo" className="size-4 shrink-0 text-accent" />
              <span>{isEn ? "Automatic refund on rejected operator transactions" : "Operatör reddettiğinde bakiye otomatik iade"}</span>
            </p>
            <p className="flex items-center gap-2 rounded-lg border border-line bg-surface px-3 py-2.5">
              <Icon name="activity" className="size-4 shrink-0 text-info" />
              <span>{isEn ? "Step-by-step live status tracking & PDF receipts" : "Adım adım canlı işlem takip ve PDF/WhatsApp makbuz"}</span>
            </p>
          </div>
        </div>
      </section>

      {/* Services */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold tracking-tight">
          {isEn ? "Services" : "Hizmet Grupları"}
        </h2>
        <div className="grid gap-4 md:grid-cols-3">
          <Link
            href="/paketler?type=domestic"
            className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 transition-colors hover:border-accent"
          >
            <div className="flex items-center justify-between">
              <CategoryBadge category="tl" size="lg" />
              <div className="flex items-center gap-1">
                <BrandMark name="Turkcell" size="xs" />
                <BrandMark name="Vodafone" size="xs" />
                <BrandMark name="Türk Telekom" size="xs" />
              </div>
            </div>
            <div>
              <h3 className="font-semibold">{isEn ? "Domestic Credit & Packages" : "Yurtiçi Kontör & Paket"}</h3>
              <p className="mt-1 text-sm text-fg-muted">
                {isEn
                  ? "Turkcell, Vodafone, Türk Telekom, BİMcell and PTTcell TL, voice, SMS & data packages."
                  : "Turkcell, Vodafone, Türk Telekom, BİMcell ve PTTcell TL, konuşma, SMS ve internet paketleri."}
              </p>
            </div>
          </Link>

          <Link
            href="/paketler?type=international"
            className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 transition-colors hover:border-accent"
          >
            <div className="flex items-center justify-between">
              <CategoryBadge category="data" size="lg" />
              <div className="flex items-center gap-1">
                <Flag code="PK" />
                <Flag code="AZ" />
                <Flag code="DE" />
                <Flag code="SA" />
              </div>
            </div>
            <div>
              <h3 className="font-semibold">{isEn ? "International Top-Up" : "Uluslararası Yükleme"}</h3>
              <p className="mt-1 text-sm text-fg-muted">
                {isEn
                  ? "Send mobile credit and internet bundles abroad with clear TRY pricing."
                  : "Yurt dışı hatlara net TL fiyatlarıyla anında bakiye ve internet paketi gönderimi."}
              </p>
            </div>
          </Link>

          <Link
            href="/paketler?type=digital"
            className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 transition-colors hover:border-accent"
          >
            <div className="flex items-center justify-between">
              <CategoryBadge category="epin" size="lg" />
              <div className="flex items-center gap-1">
                <BrandMark name="PUBG" size="xs" />
                <BrandMark name="TikTok" size="xs" />
                <BrandMark name="Imo" size="xs" />
              </div>
            </div>
            <div>
              <h3 className="font-semibold">{isEn ? "Games & Digital E-Pin" : "Oyun & Dijital E-Pin"}</h3>
              <p className="mt-1 text-sm text-fg-muted">
                {isEn
                  ? "PUBG UC, Free Fire, Valorant VP, TikTok Coin, Roblox, Steam and more."
                  : "PUBG UC, Free Fire, Valorant VP, TikTok Coin, Roblox, Steam ve canlı yayın elmasları."}
              </p>
            </div>
          </Link>
        </div>
      </section>

      {/* How it works */}
      <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
        <h2 className="mb-5 text-xl font-bold tracking-tight">
          {isEn ? "How It Works" : "Nasıl Çalışır?"}
        </h2>
        <ol className="grid gap-4 sm:grid-cols-3">
          <li className="rounded-xl border border-line bg-surface-2 p-4">
            <span className="num inline-grid size-7 place-items-center rounded-full bg-accent text-xs font-bold text-accent-fg">1</span>
            <h3 className="mt-3 font-semibold">{isEn ? "Apply or Open Demo" : "Başvurun veya Demo Açın"}</h3>
            <p className="mt-1 text-xs leading-relaxed text-fg-muted">
              {isEn
                ? "Submit the dealership form or open a read-only viewer account to inspect the panel."
                : "Bayilik başvuru formunu doldurun ya da salt okunur demo hesabı açıp paneli inceleyin."}
            </p>
          </li>
          <li className="rounded-xl border border-line bg-surface-2 p-4">
            <span className="num inline-grid size-7 place-items-center rounded-full bg-accent text-xs font-bold text-accent-fg">2</span>
            <h3 className="mt-3 font-semibold">{isEn ? "Load Balance" : "Bakiye Bildirimi Yapın"}</h3>
            <p className="mt-1 text-xs leading-relaxed text-fg-muted">
              {isEn
                ? "Submit your bank transfer reference and receipt; balance updates right after approval."
                : "Havale referansı ve dekontunuzu ekleyin; yönetici onayının ardından bakiyeniz tanımlanır."}
            </p>
          </li>
          <li className="rounded-xl border border-line bg-surface-2 p-4">
            <span className="num inline-grid size-7 place-items-center rounded-full bg-accent text-xs font-bold text-accent-fg">3</span>
            <h3 className="mt-3 font-semibold">{isEn ? "Sell & Track Live" : "Yükleyin ve Takip Edin"}</h3>
            <p className="mt-1 text-xs leading-relaxed text-fg-muted">
              {isEn
                ? "Complete sales in seconds, share WhatsApp/PDF receipts, and export tax reports."
                : "Saniyeler içinde yükleme yapın, WhatsApp/PDF makbuz paylaşın ve CSV raporlarınızı alın."}
            </p>
          </li>
        </ol>
      </section>
    </div>
  );
}
