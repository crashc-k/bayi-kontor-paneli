"use client";

import { useState } from "react";
import { PublicShell } from "@/components/public/PublicShell";
import { usePrefs } from "@/components/providers/Prefs";
import { Icon } from "@/components/ui/Icon";
import { Button, Card, errorText, Field, inputCls } from "@/components/ui/primitives";
import { api, ApiFailure } from "@/lib/api";

const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE?.trim() || "";
const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL?.trim() || "";
const SUPPORT_WHATSAPP = process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP?.replace(/\D/g, "") || "";

export default function IletisimPage() {
  const { t, lang } = usePrefs();
  const isEn = lang === "en" || lang === "ar" || lang === "fa";

  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!fullName.trim() || !phone.trim() || !email.trim()) {
      setError(new ApiFailure("INVALID_FULLNAME", isEn ? "Please fill in required fields." : "Lütfen zorunlu alanları doldurun.", 400));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api.submitDealerApplication({
        fullName: fullName.trim(),
        companyName: companyName.trim() || undefined,
        phone: phone.trim(),
        email: email.trim(),
        city: city.trim() || undefined,
        message: message.trim() || undefined,
      });
      setDone(true);
      setFullName("");
      setCompanyName("");
      setPhone("");
      setEmail("");
      setCity("");
      setMessage("");
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <PublicShell>
      <div className="mx-auto grid max-w-4xl gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        <Card title={isEn ? "Dealer Application Form" : "Bayilik Başvuru Formu"} id="apply-form">
          {done ? (
            <div className="space-y-3 rounded-lg bg-ok-soft p-4 text-sm text-ok">
              <p className="flex items-start gap-2 font-medium">
                <Icon name="check" className="mt-0.5 size-4 shrink-0" />
                <span>
                  {isEn
                    ? "Your dealership application has been received. Our team will contact you shortly."
                    : "Bayilik başvurunuz alındı. Ekibimiz en kısa sürede sizinle iletişime geçecektir."}
                </span>
              </p>
              <Button size="sm" variant="secondary" onClick={() => setDone(false)}>
                {isEn ? "Submit another" : "Yeni başvuru gönder"}
              </Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4" noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="app-name" label={isEn ? "Full Name *" : "Ad Soyad *"}>
                  <input
                    id="app-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={isEn ? "Your full name" : "Adınız Soyadınız"}
                    className={inputCls}
                  />
                </Field>
                <Field id="app-company" label={isEn ? "Shop / Company" : "Firma / Mağaza Adı"}>
                  <input
                    id="app-company"
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder={isEn ? "Optional" : "İsteğe bağlı"}
                    className={inputCls}
                  />
                </Field>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="app-phone" label={isEn ? "Phone *" : "Telefon *"}>
                  <input
                    id="app-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05XX XXX XX XX"
                    className={inputCls}
                  />
                </Field>
                <Field id="app-email" label={isEn ? "Email *" : "E-posta *"}>
                  <input
                    id="app-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="bayi@ornek.com"
                    className={inputCls}
                  />
                </Field>
              </div>
              <Field id="app-city" label={isEn ? "City" : "Şehir"}>
                <input
                  id="app-city"
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder={isEn ? "e.g. Istanbul" : "Örn: İstanbul"}
                  className={inputCls}
                />
              </Field>
              <Field id="app-msg" label={isEn ? "Message / Note" : "Mesaj / Not"}>
                <textarea
                  id="app-msg"
                  rows={3}
                  maxLength={1000}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder={isEn ? "Estimated daily volume or questions…" : "Tahmini günlük hacim veya sorularınız…"}
                  className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm placeholder:text-fg-subtle"
                />
              </Field>

              {error !== null && (
                <p role="alert" className="flex items-start gap-2 rounded-lg bg-err-soft p-3 text-[13px] text-err">
                  <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
                  <span>{errorText(t, error)}</span>
                </p>
              )}

              <Button type="submit" variant="primary" className="w-full" disabled={busy} aria-busy={busy}>
                {busy
                  ? isEn
                    ? "Submitting…"
                    : "Gönderiliyor…"
                  : isEn
                    ? "Submit Application"
                    : "Başvuruyu Gönder"}
              </Button>
            </form>
          )}
        </Card>

        <div className="space-y-4">
          <Card title={isEn ? "Support Channels" : "İletişim & Destek"} id="contact-info">
            <div className="space-y-3 text-sm">
              {SUPPORT_PHONE && (
                <a
                  href={`tel:${SUPPORT_PHONE.replace(/[^\d+]/g, "")}`}
                  className="flex items-center gap-2.5 rounded-lg border border-line bg-surface-2 px-3 py-2.5 hover:border-accent"
                >
                  <Icon name="phone" className="size-4 text-accent" />
                  <span dir="ltr" className="font-medium">{SUPPORT_PHONE}</span>
                </a>
              )}
              {SUPPORT_EMAIL && (
                <a
                  href={`mailto:${SUPPORT_EMAIL}`}
                  className="flex items-center gap-2.5 rounded-lg border border-line bg-surface-2 px-3 py-2.5 hover:border-accent"
                >
                  <Icon name="globe" className="size-4 text-accent" />
                  <span dir="ltr" className="font-medium">{SUPPORT_EMAIL}</span>
                </a>
              )}
              {SUPPORT_WHATSAPP && (
                <a
                  href={`https://wa.me/${SUPPORT_WHATSAPP}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 rounded-lg border border-ok/40 bg-ok-soft px-3 py-2.5 font-medium text-ok hover:opacity-90"
                >
                  <span>WhatsApp {isEn ? "Support" : "Destek"}</span>
                </a>
              )}
              {!SUPPORT_PHONE && !SUPPORT_EMAIL && !SUPPORT_WHATSAPP && (
                <p className="text-xs leading-relaxed text-fg-muted">
                  {isEn
                    ? "Direct phone, email and WhatsApp lines can be configured via environment variables. You can use the application form on the left right away."
                    : "Telefon, e-posta ve WhatsApp hatları tanımlandığında burada otomatik görünür. Soldaki başvuru formundan hemen bize ulaşabilirsiniz."}
                </p>
              )}
            </div>
          </Card>

          <Card title={isEn ? "Operating Hours" : "Çalışma Saatleri"} id="contact-hours">
            <p className="text-sm text-fg-muted">
              {isEn
                ? "Automatic top-up system runs 24/7. Dealer approvals and live support are handled daily."
                : "Otomatik yükleme sistemi 7/24 açıktır. Bayilik onayları ve destek talepleri her gün yanıtlanır."}
            </p>
          </Card>
        </div>
      </div>
    </PublicShell>
  );
}
