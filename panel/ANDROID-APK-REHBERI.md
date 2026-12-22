# Android Uygulaması (APK) Üretme Rehberi (Capacitor)

Mevcut web paneli (`https://dealerbalance.vercel.app`) **Capacitor** ile tek bir yerel Android uygulaması (APK) olarak paketlenmeye hazırdır. Tüm giriş, cüzdan, yükleme, rapor ve çevrimdışı uyarıları canlı sunucudan çalışır — uygulama güncellendikçe APK'yı tekrar kurman gerekmez.

## Gereksinimler
- Node.js (kurulu)
- [Android Studio](https://developer.android.com/studio) (Android SDK + Gradle için)

## 3 Adımda APK Alma
`panel` klasöründe sırayla çalıştır:

1. **Capacitor paketlerini ekle ve Android projesini oluştur:**
   ```bash
   npm install @capacitor/core @capacitor/cli @capacitor/android
   npx cap add android
   npx cap sync android
   ```
2. **Android Studio'da aç ve APK üret:**
   ```bash
   npx cap open android
   ```
   Android Studio açılınca üst menüden **Build → Build Bundle(s) / APK(s) → Build APK(s)** seç.
3. **Çıktı dosyası:**
   `panel/android/app/build/outputs/apk/debug/app-debug.apk` (telefona doğrudan kurulabilir).
   Play Store yayını için **Build → Generate Signed Bundle / APK → Android App Bundle (.aab)** adımı kullanılır.

> **Not:** Farklı bir alan adına geçtiğinde yalnız `panel/capacitor.config.json` içindeki `server.url` adresini güncelleyip `npx cap sync android` çalıştırman yeterlidir.
