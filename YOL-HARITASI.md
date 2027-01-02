# Yol Haritası ve Checkpoint Planı (Seçilen Özellikler)

**Durum:** `cp-11` → `cp-30-referans-ince-detaylar` (`54083cf`) tamamlandı ve yayında. Sıradaki plan: `cp-31` → `cp-34` (BestKontor eksik parça raporu + 7 güvenlik denetim düzeltmesi).  
**Başlangıç Checkpoint:** `cp-10-neon-baglantisi` (`5d39521`)  
**Geri alma komutu:** `git checkout <etiket> -- .`

---

## Tamamlanan Checkpoint'ler (`cp-11` → `cp-16`)

### `cp-11-somut-eksikler` (`8676194`) — `[x]` Tamamlandı
- `[x]` **2.1** Otomatik mutabakat zamanlayıcısı (`GET/POST /api/cron/reconcile` + `panel/vercel.json`)
- `[x]` **2.2** Havale reddetme arayüzü & dekont eki (`/wallet` Reddet + PNG/JPG/WEBP/PDF ≤300 KB)
- `[x]` **2.6** Canlı sağlayıcı durum ekranı (`/settings` ← `GET /api/admin/providers`)
- `[x]` **2.5 (kısmi)** Kalıcı PostgreSQL giriş deneme sınırı (`login_attempts`)
- `[x]` **5.4 (kısmi)** `/transactions` çakışan `REFUND` süzgeci kaldırıldı (tek `FAILED`)

### `cp-12-audit-2fa-ve-kur` (`e6c506a`) — `[x]` Tamamlandı
- `[x]` **2.4** Yönetici işlem günlüğü (`admin_audit_logs` + `GET /api/admin/audit` + `/settings` kartı)
- `[x]` **2.5** İki adımlı doğrulama — RFC 6238 TOTP 2FA (`/api/auth/2fa`, `/login` dinamik 6 haneli kod)
- `[x]` **1.4** Döviz & kur bazlı otomatik fiyatlandırma (`exchange_rates` + `/api/admin/fx` + toplu yeniden fiyatlama)

### `cp-13-raporlama-ve-finans` (`17d8a61`) — `[x]` Tamamlandı
- `[x]` **5.1** Ayrı **`/reports`** kârlılık sayfası (`GET /api/reports/profit` — operatör, kategori, bayi bazlı)
- `[x]` **5.2** Düşük bakiye eşiği uyarısı & bugünkü ciro/kâr özeti
- `[x]` **5.3** Hafif e-Fatura / e-Arşiv taslağı (`GET /api/admin/invoices/draft?format=csv|json`)
- `[x]` **5.4** Basınca anlık bellekte üretilen cüzdan ekstresi indirme (`GET /api/wallet/statement?format=csv` + `/wallet` İndir butonu)

### `cp-14-bayi-hizi-ve-satis` (`1c42cc9`) — `[x]` Tamamlandı
- `[x]` **3.1** Favori numaralar (`favorite_targets` + `/api/favorites`) & işlem çekmecesinden tek tık **Tekrar Yükle**
- `[x]` **3.2** WhatsApp & SMS makbuz paylaşımı + PDF/Yazdır (`TxDrawer` ve `TopupDialog`)
- `[x]` **3.4** Numaradan otomatik TR operatör önerisi (`operatorDetect.ts` + `/domestic`)
- `[x]` **3.5** E-Pin / referans tek tık kopyalama & SMS paylaşımı (`TopupDialog` + `TxDrawer`)

### `cp-15-islem-takip-ve-cevrimdisi` (`ebca688`) — `[x]` Tamamlandı
- `[x]` **4.1** Uygulama içi **`/status`** adım adım işlem takip sayfası (push bildirimi değil, 15 sn oto-yenilemeli)
- `[x]` **4.3** Çevrimdışı durum uyarısı (`OfflineBanner` — internet kopunca çift tıklamayı önleyen uyarı bandı)

### `cp-16-android-apk` — `[x]` Tamamlandı
- `[x]` **4.2** Capacitor Android APK yapılandırması (`panel/capacitor.config.json` + `panel/ANDROID-APK-REHBERI.md`)

### `cp-20-imge-bilesenleri` — `[x]` Tamamlandı
- `[x]` Evrensel operatör/marka amblemleri (`BrandMark`) ve kategori piktogramları (`CategoryBadge`), paket kartları, telefon girişi (`✓`/`✕`) ve onay diyaloğu görsel özet bandı

### `cp-21-gorsel-alisveris-ekranlari` — `[x]` Tamamlandı
- `[x]` Ana sayfa 3 büyük görsel alışveriş kısayolu, `QuickTopup`, `/domestic`, `/international`, `/digital` görsel seçiciler ve `/wallet` ekstre başlık hizası düzeltmesi

### `cp-22-marka-resimleri-uretimi` — `[x]` Tamamlandı
- `[x]` 6 marka için özel 3D afiş/arka plan görselleri (`panel/public/brands/`: Turkcell, Vodafone, Türk Telekom, PUBG Mobile, TikTok, Imo)

### `cp-23-secili-marka-arkaplani` — `[x]` Tamamlandı
- `[x]` Büyük resimli marka seçim kartları (`BrandPickerCards`), seçili markanın resmi arka planda açılan `BrandStage` + `TopupDialog` arka planı, `/domestic` `flex-wrap` ve `/international` 2 satır paket başlığı

---

## Sıradaki Checkpoint'ler (`cp-31` → `cp-34` — BestKontor Eksik Parça Raporu + Denetim Düzeltmeleri)

### Yerel Kasa Taşıma (Onay: A — `C:\Users\bruh\Avenox Beyin`)
- `[x]` `G:\Drive'ım\Avenox Beyin` → `C:\Users\bruh\Avenox Beyin` kopyalandı (174 gerçek dosya, 51 klasör; 3 `.gdoc` kısayolu Drive'da kaldı), `GEMINI.md`, `CLAUDE.md` ve `settings.json` yeni yerel yola çevrildi

### `cp-31-kimlik-bayi-kodu-ve-denetim` — `[x]` Tamamlandı
- `[x]` `KALAN-BAKIYELER.md` 7 güvenlik denetim maddesi (`create-user.ts` yükseltmede eski oturum+2FA temizliği, `change-password` rate-limit+2FA+audit, `requireUser` sunucu tarafı `mustChangePassword` kilidi, admin kendi şifresinde mevcut şifre+2FA, `login` hesap durumu sızıntısının giderilmesi, `logout` gerçek hata bildirimi + `/login?logoutError=1` uyarısı, yeni auth/viewer/register route testleri)
- `[x]` `users.dealer_code` (benzersiz sayısal bayi kodu, örn. `10001`), girişte **E-posta veya Bayi Kodu** kabulü + ilk alana `autoFocus`
- `[x]` **Beni hatırla** onay kutusu (30 gün / 12 saat oturum süresi)
- `[x]` Self-servis `/forgot-password` + `/reset-password` (`password_reset_tokens` tablosu; `RESEND_API_KEY` varsa e-posta gönderir, yoksa yöneticiye güvenli sıfırlama talebi oluşturur; token asla istemciye sızdırılmaz)

### `cp-32-coklu-dil-rtl-ve-destek-cubugu` — `[x]` Tamamlandı
- `[x]` 6 dil (`tr` Türkçe, `en` English, `ar` العربية, `fa` دری, `ku` Kurmancî, `lzz` Lazuri) + Arapça/Dari için otomatik `<html dir="rtl" lang="...">` (`Prefs.tsx`, `layout.tsx` ilk boyama scripti, `dict.ts`, `extraLocales.ts`, `LangSwitcher.tsx`)
- `[x]` Kalıcı üst destek çubuğu (`tel:` + `mailto:` + `WhatsApp` — `NEXT_PUBLIC_SUPPORT_PHONE`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_SUPPORT_WHATSAPP` ile hem halka açık sayfalarda hem panelde)
- `[x]` Giriş sağ vitrininde veritabanından gelen gerçek canlı istatistik şeridi (`GET /api/public/stats` — aktif paket sayısı, operatör/marka sayısı, ülke sayısı)

### `cp-33-halka-acik-vitrin-ve-bayilik-basvurusu` — `[x]` Tamamlandı
- `[x]` Oturumsuz ziyaretçiler için halka açık Ana Sayfa Vitrini (`/` oturumsuzda vitrin, oturumlu kullanıcıda doğrudan Bayi Paneli), `/paketler` (Kontör / Oyun / Tüm Paketler — `GET /api/public/catalog`, yalnız satış fiyatı, maliyet gizli), `/hakkimizda`, `/iletisim` (gerçek Bayilik Başvuru Formu -> `dealer_applications` tablosu + yönetici listesi)
- `[x]` Üst genel menü + `/login`, `/register`, `/forgot-password`, `/reset-password` üstünde `Anasayfaya dön` bağlantısı

### `cp-34-genis-katalog-ve-neon-senkron` — `[ ]` Bekliyor
- `[ ]` TR alt operatör paketleri (`BİMcell`, `PTTcell`) + `Visuals.tsx` marka amblemleri + `DOMESTIC_OPERATORS` güncellemesi
- `[ ]` Genişletilmiş Oyun / E-Pin kataloğu (`PUBG Mobile`, `Free Fire`, `Valorant VP`, `Mobile Legends`, `Roblox`, `Steam`, `TikTok`, `Imo`, `Bigo Live` — `KDV_20` vergi etiketli) + canlı Neon `seed:catalog` senkronu
- `[ ]` Not: Gerçek Best Kontör canlı API bağlantısı için sağlayıcıdan alınacak `BEST_KONTOR_API_URL` ve `BEST_KONTOR_API_KEY` ortam değişkenleri gerekir (adaptör hazır)
