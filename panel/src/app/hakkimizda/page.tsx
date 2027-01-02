"use client";

import Link from "next/link";
import { PublicShell } from "@/components/public/PublicShell";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";

export default function HakkimizdaPage() {
  const { lang } = usePrefs();
  const isEn = lang === "en" || lang === "ar" || lang === "fa";

  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl space-y-8">
        <header className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            {isEn ? "About Us" : "Hakkımızda"}
          </h1>
          <p className="text-sm leading-relaxed text-fg-muted sm:text-base">
            {isEn
              ? "A modern dealer balance platform designed for telecom shops, kiosks and digital resellers who need speed, accuracy and full auditability."
              : "Telefon bayileri, büfeler ve dijital satış noktaları için hız, doğruluk ve tam hesap şeffaflığı odağıyla geliştirilmiş modern bayi bakiye platformu."}
          </p>
        </header>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface p-5">
            <Icon name="lock" className="mb-3 size-5 text-ok" />
            <h2 className="font-semibold">{isEn ? "Double-Entry Balance Security" : "Çift Kayıtlı Bakiye Güvenliği"}</h2>
            <p className="mt-1.5 text-sm text-fg-muted">
              {isEn
                ? "Every top-up and refund is recorded atomically with idempotency keys to prevent double charges."
                : "Her yükleme ve iade tek seferlik anahtarlarla (idempotency) atomik kaydedilir; çift düşüm veya mükerrer iade engellenir."}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <Icon name="activity" className="mb-3 size-5 text-accent" />
            <h2 className="font-semibold">{isEn ? "Automatic Reconciliation" : "Otomatik Mutabakat"}</h2>
            <p className="mt-1.5 text-sm text-fg-muted">
              {isEn
                ? "Timed-out operator responses stay protected in pending state until verified, never refunding prematurely."
                : "Zaman aşımına uğrayan operatör yanıtları doğrulanana kadar güvenle bekletilir; hatalı iade yapılmaz."}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <Icon name="barChart" className="mb-3 size-5 text-info" />
            <h2 className="font-semibold">{isEn ? "Accounting & Tax Ready" : "Muhasebe ve Vergi Uyumu"}</h2>
            <p className="mt-1.5 text-sm text-fg-muted">
              {isEn
                ? "Separate tracking for TR special base, VAT 20% digital items and international packages with instant CSV exports."
                : "Özel matrah (TR), KDV %20 (dijital/E-Pin) ve yurt dışı satışları ayrı takip edilir; tek tıkla CSV raporlanır."}
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface p-5">
            <Icon name="globe" className="mb-3 size-5 text-warn" />
            <h2 className="font-semibold">{isEn ? "6 Languages & RTL Support" : "6 Dil ve RTL Desteği"}</h2>
            <p className="mt-1.5 text-sm text-fg-muted">
              {isEn
                ? "Built for diverse dealers with Turkish, English, Arabic (RTL), Dari (RTL), Kurmancî and Lazuri."
                : "Türkçe, İngilizce, Arapça (RTL), Dari (RTL), Kurmancî ve Lazuri dil seçenekleriyle her bayinin kolayca kullanması için tasarlandı."}
            </p>
          </div>
        </section>

        <div className="flex flex-wrap gap-3 rounded-xl border border-line bg-surface p-5">
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold">{isEn ? "Ready to become a dealer?" : "Bayimiz olmak ister misiniz?"}</h2>
            <p className="mt-0.5 text-sm text-fg-muted">
              {isEn ? "Send your details and our team will contact you." : "Bilgilerinizi bırakın, ekibimiz sizinle iletişime geçsin."}
            </p>
          </div>
          <Link
            href="/iletisim"
            className="inline-flex h-10 items-center rounded-lg bg-accent px-4 text-sm font-semibold text-accent-fg hover:opacity-90"
          >
            {isEn ? "Dealer Application" : "Bayilik Başvurusu"}
          </Link>
        </div>
      </div>
    </PublicShell>
  );
}
