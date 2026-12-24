# Canlı Yayın Rehberi (Neon + Vercel + PWA)

Bu proje tarayıcıda canlıya çıkmaya ve telefonda **PWA** ("Ana ekrana ekle") olarak uygulama gibi kullanılmaya hazırdır.

## 1. Neon PostgreSQL Veritabanı (Ücretsiz katmanla başlar)
1. [console.neon.tech](https://console.neon.tech) üzerinden ücretsiz bir proje oluştur.
2. **Connection string** değerini kopyala (`postgresql://...`).

## 2. Vercel Üzerinden Yayınlama
1. Kod GitHub'da **public** (herkese açık) bir depoda: depoya sır, `.env`, bağlantı dizesi ya da gerçek müşteri verisi **asla** gönderme. Vercel'de bu depoyu seçeceksin.
2. [vercel.com/new](https://vercel.com/new) sayfasında repoyu seç.
3. **Root Directory** alanını `panel` olarak ayarla (*Include source files outside of the Root Directory* açık kalsın).
4. **Environment Variables** bölümüne şu değerleri ekle (git'e **asla** yazma):
   - `DATABASE_URL` = Neon bağlantı dizesi (üretimde yoksa uygulama açık hata verir; bellek içi veritabanına düşmez)
   - `CRON_SECRET` = uzun rastgele bir değer (ör. `openssl rand -hex 32`). Vercel cron isteğine bunu `Authorization: Bearer ...` olarak ekler. Tanımlı değilse `/api/cron/reconcile` kapalı kalır ve sunucu logunda hata görünür.
   - *(Opsiyonel — Reloadly gerçek API)*:
     - `RELOADLY_CLIENT_ID` = ...
     - `RELOADLY_CLIENT_SECRET` = ...
     - `RELOADLY_ENV` = `sandbox` *(canlıya geçince `live`)*
   - Kurulum komutu `panel/vercel.json` içindeki `installCommand` ile gelir: `../neon-topup-test` bağımlılıkları da kurulur (yoksa derleme `Can't resolve 'ws'` ile düşer). Vercel ayarlarında *Install Command* alanını ayrıca değiştirme.
5. **Deploy** butonuna bas. Yayın sonrası `https://<alan-adin>/api/health` adresi `{"ok":true,"db":"neon"}` döner.

### Cron (takılı işlem mutabakatı) sıklığı
`panel/vercel.json` günde **bir kez** (`0 3 * * *`, UTC) çalışır: Vercel ücretsiz (Hobby) planda daha sık ifade yayını başarısız yapar ve çalışma saati o saat içinde kayabilir ([Vercel belgesi](https://vercel.com/docs/cron-jobs/usage-and-pricing)). Arada takılan işlemleri yönetici `POST /api/admin/reconcile` ile elle çözebilir.

## 3. İlk Gerçek Yönetici Hesabı (Üretimde)
Üretim (`NODE_ENV=production`) modunda demo hesapları (`bayi1234` / `admin1234`) **otomatik oluşturulmaz**.
`DATABASE_URL` ortam değişkenini ayarlayıp `panel` klasöründe şu komutu çalıştırarak ilk yöneticiyi (ve cüzdanını) güvenle oluşturabilirsin:
```bash
npm run create-user -- admin@alanadin.com "Ad Soyad" ADMIN "GUCLU_SIFRENIZ"
```
Yönetici giriş yaptıktan sonra yeni bayileri `POST /api/admin/users` üzerinden de açabilir.

## 4. Telefona Uygulama Gibi Kurma (PWA)
- **Android (Chrome):** Siteyi aç → sağ üst üç nokta → **Uygulamayı yükle / Ana ekrana ekle**.
- **iPhone (Safari):** Siteyi aç → Paylaş ikonu → **Ana Ekrana Ekle**.
- Güvenlik notu: `/api/*` finansal istekleri ve oturum yanıtları Service Worker tarafından **asla** önbelleğe alınmaz.

## 5. Güvenlik & Canlı Öncesi Son Kontrol Listesi
- [ ] `NODE_ENV=production` iken `x-demo-mode` başlığı devre dışıdır.
- [ ] Demo onay / demo modu düğmeleri üretimde gizlidir; havale onayı ve SMMM raporu yalnız `ADMIN` rolüne açıktır.
- [ ] Tüm API uçları (`packages` dahil) `bk_session` (`HttpOnly; Secure; SameSite=Lax`) oturumu gerektirir.
- [ ] Canlı para öncesi şirket/SMMM + sağlayıcı API (Reloadly / TR toptancı) anlaşmaları tamamlanmalıdır.
