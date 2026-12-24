# Android Uygulaması (APK) Rehberi (Capacitor 9.2.1)

Uygulama, web panelini (`capacitor.config.json` > `server.url`) telefonda açan bir kabuktur. Sayfalar canlı sunucudan gelir: sitedeki değişiklik için APK yeniden kurulmaz. **Aşağıdakiler değişirse APK yeniden derlenip telefonlara yeniden kurulmalıdır:** sunucu adresi (alan adı), uygulama adı, simge, izinler, `mobil-www` içeriği, Capacitor sürümü.

> **Deneme sürümü, henüz dağıtmayın.** `https://dealerbalance.vercel.app` proje sahibine aittir (24.12.2026, kendi beyanı). Sitenin bu sürümle yayınlandığı ve uygulamanın telefonda çalıştığı henüz doğrulanmadı. Uygulama bu adrese kullanıcı adı ve parola gönderir.

Denenen ortam: Windows 10, Node 24, JDK 21, Android SDK Platform 37.0, Build-Tools 36.0.0, Gradle 9.8.2. Debug APK (1.1) üretildi ve dosya üzerinde incelendi; **telefonda ya da emülatörde henüz açılmadı.**

## Bir kez yapılacak kurulum

Android Studio **zorunlu değildir**.

1. Node.js 24 veya üstü (Capacitor komut aracı bunu ister).
2. JDK 21.
3. Android SDK: [komut satırı araçlarını](https://developer.android.com/studio#command-line-tools-only) indirip `%USERPROFILE%\Android\Sdk\cmdline-tools\latest` içine açın, sonra PowerShell'de (lisans sorulursa okuyup kabul edin):
   ```powershell
   $sdk = "$env:USERPROFILE\Android\Sdk"
   & "$sdk\cmdline-tools\latest\bin\android.exe" --sdk="$sdk" sdk install "platforms/android-37.0" "build-tools/36.0.0" "platform-tools"
   ```
   Paket adındaki ayraç `/` işaretidir.
4. Bağımlılıklar: `panel` klasöründe `npm ci`.

## APK üretme (tek komut)

`panel` klasöründe:

```powershell
npm run android:debug
```

Komut `cap sync android` ve `gradlew assembleDebug` çalıştırır. İlk çalıştırma Gradle ve kütüphaneleri indirdiği için birkaç dakika sürer (denemede yaklaşık 4 dakika).

Çıktı: `panel\android\app\build\outputs\apk\debug\app-debug.apk`

`JAVA_HOME` tanımlı değilse `C:\Program Files\Java\jdk-21*`, `ANDROID_HOME` tanımlı değilse `%USERPROFILE%\Android\Sdk` ve `%LOCALAPPDATA%\Android\Sdk` aranır. Başka yerdeyse yalnız o pencere için verin:

```powershell
$env:JAVA_HOME = "C:\Program Files\Java\jdk-21.0.12"
$env:ANDROID_HOME = "C:\Users\<ad>\Android\Sdk"
```

Yalnız yapılandırmayı Android projesine aktarmak için: `npm run android:sync`. `panel/android` klasörü depodadır; `npx cap add android` **tekrar çalıştırılmaz**.

## Telefona kurma

- **Kabloyla:** telefonda Geliştirici seçenekleri > USB hata ayıklama açık olsun, kabloyu takıp onaylayın:
  ```powershell
  & "$env:USERPROFILE\Android\Sdk\platform-tools\adb.exe" install -r android\app\build\outputs\apk\debug\app-debug.apk
  ```
- **Dosyayla:** APK'yı telefona kopyalayıp açın; "bilinmeyen kaynaklardan yükleme" iznini o uygulama için verin.

En az Android 8.0 (API 26) gerekir. Debug imzası bilgisayara özeldir: başka bilgisayarda üretilen APK eskisinin üzerine kurulmaz (önce kaldırın). Debug APK'da WebView hata ayıklaması açıktır; bilgisayara bağlayan biri oturumu inceleyebilir.

## Alan adı değişince

1. `panel/capacitor.config.json` içindeki `server.url` değerini güncelleyin.
2. `android/app/build.gradle` içinde `versionCode` değerini bir artırın.
3. `npm run android:debug` (yayın için aşağıdaki imzalı derleme) ile **APK'yı yeniden derleyin ve telefonlara yeniden kurun**. Yalnız `cap sync` çalıştırmak kurulu uygulamayı değiştirmez.

## İndirme ve yazdırma (sürüm 1.1, `versionCode` 2)

**Cihazda ya da emülatörde henüz denenmedi.** Sayfa tarafı tarayıcıda taklit köprüyle, APK ise dosya üzerinde denetlendi.

**Çalışması için iki şey birlikte gerekir:** site bu sürümle yayınlanmalı (mantık sayfadadır) ve telefonda sürüm 1.1 APK kurulu olmalıdır. Site yayınlanmadan yeni APK bir şey değiştirmez; site yayınlanıp telefonda eski APK kalırsa "uygulamayı güncelleyin ya da tarayıcıdan açın" uyarısı çıkar.

| Özellik | Uygulamada ne olur |
| --- | --- |
| CSV/JSON indirme (İşlemler, Cüzdan ekstresi, muhasebe, e-fatura taslağı), dekont | Sistem paylaş ekranı açılır. "İndirilenler"e kaydetme seçeneği telefondaki uygulamalara bağlıdır (Dosyalar, Drive vb.) |
| Makbuz yazdırma | Android yazdırma ekranı açılır; "PDF olarak kaydet" de buradadır |

Depolama izni istenmez. Paylaşılan dosyanın geçici kopyası uygulama önbelleğinde durur; sonraki indirmede ve uygulama yeniden açıldığında silinir. Tarayıcı ve PWA davranışı değişmedi.

## Cihazda denenecekler

- Her indirme düğmesi: dosya adı, Türkçe karakterler, Excel'de CSV; paylaş ekranını geri tuşuyla kapatınca "iptal edildi".
- Makbuz: yazdırma, PDF olarak kaydetme, iptal.
- Dekont yükleme (dosya seçici) ve kopyalama.

WhatsApp ve SMS bağlantıları ile sunucu dışı siteler sistem uygulamasında açılacak şekilde ayarlıdır (Capacitor varsayılanı).

Sunucuya ulaşılamazsa `mobil-www/index.html` ("Bağlantı yok, tekrar dene") gösterilir (`server.errorPath`). Capacitor bu sayfayı sunucu 4xx/5xx hata kodu döndürdüğünde de gösterir.

## Yayın (Play Store): kullanıcının işi

Henüz yapılmadı ve release derlemesi denenmedi.

1. **İmza anahtarını siz üretirsiniz** (`keytool` ya da Android Studio > Build > Generate Signed Bundle / APK). Anahtar dosyası ve parolası **depoya asla girmez**; en az iki güvenli yerde yedekleyin. Kaybedilirse uygulamaya güncelleme çıkarılamayabilir (Play Uygulama İmzalama kullanılıyorsa yükleme anahtarı Google'dan sıfırlatılabilir; Play dışı dağıtımda geri dönüşü yoktur).
2. Play'e `.aab` yüklenir: `gradlew bundleRelease` imzasız paket üretir, imzalanması gerekir (Android Studio'daki imzalı paket adımı bunu birlikte yapar).
3. Her yüklemede `versionCode` artar.

### Google Play kuralları (24.12.2026'da resmi sayfalardan okunan)

- **Hedef API:** 31 Ağustos 2026'dan beri yeni uygulama ve güncellemeler en az API 36 hedeflemeli ([kaynak](https://developer.android.com/google/play/requirements/target-sdk)). Bu proje 37 hedefliyor.
- **Web görünümü:** bir siteyi, sahibinin ya da yöneticisinin izni olmadan web görünümünde sunan uygulamalar yasak ([spam politikası](https://support.google.com/googleplay/android-developer/answer/9899034)). Site size ait olsa da yalnız web görünümünden ibaret uygulamanın "asgari işlevsellik" incelemesinde reddedilme riski vardır; **bu ölçütün güncel metni doğrulanamadı.**
- **Yeni kişisel geliştirici hesabı** (13 Kasım 2023 sonrası): yayından önce en az 12 test kullanıcısıyla 14 gün kesintisiz kapalı test ([kaynak](https://support.google.com/googleplay/android-developer/answer/14151465)).
- **Play dışı dağıtım:** Android geliştirici doğrulaması bazı ülkelerde 30 Eylül 2026'da başladı, 2027'de genişleyecek ([kaynak](https://developer.android.com/developer-verification)). APK elden dağıtılacaksa bunu kontrol edin.
- Para yükleme/bayilik uygulamalarına özel finans ve ödeme politikaları **incelenmedi**.

## Sorun giderme

| Belirti | Çözüm |
| --- | --- |
| `JDK 21 bulunamadı` / `invalid source release: 21` | `JAVA_HOME` değerini JDK 21 klasörüne verin |
| `Android SDK bulunamadı` / `SDK location not found` | `ANDROID_HOME` verin |
| `failed to find target 'android-37.0'` | Kurulum 3. adımdaki paketi yükleyin |
| Yol ASCII olmayan karakter içeriyor hatası | `android/gradle.properties` içinde `android.overridePathCheck=true` var (bu projede Türkçe karakterli yolda yeterli oldu; yalnız "deneysel" uyarısı verir). Yine takılırsa depoyu `C:\dev\...` gibi bir yola kopyalayın |
| Hep "Bağlantı yok" | Telefonun tarayıcısında `server.url` adresini açın; açılmıyorsa sorun adres ya da ağdadır |
| `INSTALL_FAILED_UPDATE_INCOMPATIBLE` | Eski uygulamayı kaldırıp yeniden kurun |
| Dosyalar kilitli / derleme tuhaf | `android` klasöründe `.\gradlew.bat --stop`, sonra yeniden derleyin |
