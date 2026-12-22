# Canlı Yayın Rehberi (Neon + Vercel + PWA)

Bu proje tarayıcıda canlıya çıkmaya ve telefonda **PWA** ("Ana ekrana ekle") olarak uygulama gibi kullanılmaya hazırdır.

## 1. Neon PostgreSQL Veritabanı (Ücretsiz katmanla başlar)
1. [console.neon.tech](https://console.neon.tech) üzerinden ücretsiz bir proje oluştur.
2. **Connection string** değerini kopyala (`postgresql://...`).

## 2. Vercel Üzerinden Yayınlama
1. Repoyu GitHub'a (özel/private repo) gönder.
2. [vercel.com/new](https://vercel.com/new) sayfasında repoyu seç.
3. **Root Directory** alanını `panel` olarak ayarla (*Include source files outside of the Root Directory* açık kalsın).
4. **Environment Variables** bölümüne şu değerleri ekle (git'e **asla** yazma):
   - `DATABASE_URL` = Neon bağlantı dizesi
   - *(Opsiyonel — Reloadly gerçek API)*:
     - `RELOADLY_CLIENT_ID` = ...
     - `RELOADLY_CLIENT_SECRET` = ...
     - `RELOADLY_ENV` = `sandbox` *(canlıya geçince `live`)*
5. **Deploy** butonuna bas. Yayın sonrası `https://<alan-adin>/api/health` adresi `{"ok":true,"db":"neon"}` döner.

## 3. İlk Gerçek Yönetici Hesabı (Üretimde)
Üretim (`DATABASE_URL` tanımlı) modunda demo hesapları (`bayi1234` / `admin1234`) **otomatik oluşturulmaz**.
İlk yönetici şifresini üretmek için yerel bilgisayarda:
```bash
node -e "const c=require('crypto'),s=c.randomBytes(16).toString('hex');console.log('scrypt$'+s+'$'+c.scryptSync(process.argv[1],s,64).toString('hex'))" "GUCLU_SIFRENIZ"
```
Çıkan hash'i Neon SQL Editor üzerinden `users` tablosundaki yönetici hesabının `password_hash` alanına (ve `role='ADMIN'`) yaz.

## 4. Telefona Uygulama Gibi Kurma (PWA)
- **Android (Chrome):** Siteyi aç → sağ üst üç nokta → **Uygulamayı yükle / Ana ekrana ekle**.
- **iPhone (Safari):** Siteyi aç → Paylaş ikonu → **Ana Ekrana Ekle**.
- Güvenlik notu: `/api/*` finansal istekleri ve oturum yanıtları Service Worker tarafından **asla** önbelleğe alınmaz.

## 5. Güvenlik & Canlı Öncesi Son Kontrol Listesi
- [ ] `NODE_ENV=production` iken `x-demo-mode` başlığı devre dışıdır.
- [ ] Demo onay / demo modu düğmeleri üretimde gizlidir; havale onayı ve SMMM raporu yalnız `ADMIN` rolüne açıktır.
- [ ] Tüm API uçları (`packages` dahil) `bk_session` (`HttpOnly; Secure; SameSite=Lax`) oturumu gerektirir.
- [ ] Canlı para öncesi şirket/SMMM + sağlayıcı API (Reloadly / TR toptancı) anlaşmaları tamamlanmalıdır.
