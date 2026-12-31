# Açık işler (2026-12-20)

Karar: banka referansı benzersizliği **bayi başına** kalır (kullanıcı kararı). Kod değişikliği gerekmiyor.

- [ ] Eşzamanlılık testleri (çift istek, çift toparlama, çift onay) gerçek Neon'da bir kez koşulacak (yerel PGlite sıralı çalışır).
- [x] Yönetici uçlarının hepsinde gerçek yetki kontrolü var (`requireAdmin`, 2026-12-30 doğrulandı).
- [x] Toparlama (reconcile) için zamanlayıcı eklendi: `/api/cron/reconcile` + `panel/vercel.json` (`cp-11-somut-eksikler`).
- [ ] Bakiye sayfasındaki "Onay bekliyor" kartı ve mobil/bayrak görünümü ekranda doğrulanmadı.
- [x] "Hatalı" ve "İade edildi" süzgeçleri teke indirildi (`FAILED`, `cp-11-somut-eksikler`).
- [ ] Eski veritabanında küçük harfli çift banka referansı varsa setup.ts upper() indeksini kuramaz.
- [x] Avenox Beyin kasası okundu (2026-12-22).
- [ ] Sağlayıcı adaptörleri (Best Kontör, Asia Telecom) gerçek API yerine simülasyon.

## cp-2..cp-8 denetimi (2026-12-22, DUZELT), canlıdan önce kapanacak
- [x] Üretimde sağlayıcısı olmayan satış simülasyonla SUCCESS oluyor (`topupService.ts` + `providers/index.ts`: üretimde `PROVIDER_NOT_CONFIGURED` ile güvenli iade, `cp-9`).
- [x] `admin/deposits` listeleme ve reddetmede `requireAdmin` eklendi (`cp-9`).
- [x] `DATABASE_URL` yoksa bile `NODE_ENV=production` iken demo şifreleri (`bayi1234`/`admin1234`) yazılmıyor (`seed.ts`, `cp-9`).
- [x] Üretimde yönetici/bayi hesabı oluşturma yolu eklendi (`npm run create-user` CLI + `POST/GET /api/admin/users`) ve `YAYIN-REHBERI.md` güncellendi (`cp-9`).
- [x] Reloadly belirsiz 2xx yanıtta `timeout: true` (iade yok) ve `queryConfiguredProviderStatus` `recovery.ts` toparlamasına bağlandı (`cp-9`).
- [x] Girişte deneme sınırı eklendi (`POST /api/auth/login` 15 dk / 10 hata -> `429 TOO_MANY_ATTEMPTS`, `cp-9`).
- [x] Özel GitHub deposu: https://github.com/crashc-k/bayi-kontor-paneli (2026-12-22).
- [x] 2026-12-22 cp-16 denetimi: 10 bulgu kapandı, denetçi ONAY (`cp-17-denetim-duzeltme`).
- [x] cp-17 denetiminden kalan dört güvenlik maddesi kapandı, denetçi ONAY (`cp-22-guvenlik`).
- [ ] Diğer bakiyeler: ayrıntı yerel KALAN-BAKIYELER.md (depo public).
- [ ] Karar: toparlama zamanlayıcısı günde 1 kez; A: böyle kalsın, B: ücretsiz dış zamanlayıcı.
- [x] Android uygulamasının bağlandığı alan adı kullanıcıya ait (kullanıcı beyanı, 2026-12-24).
- [ ] Kur ile yeniden fiyatlama çalışmıyor: paketlerde kaynak maliyet alanı doldurulmuyor.
- [ ] Muhasebe ve işlem CSV'leri 5000 kayıtta uyarısız kesiliyor.
- [x] Avenox Beyin kasasına oturum kartı yazıldı (2026-12-24).

## Android uygulaması (cp-18, 2026-12-24)
- [x] Android projesi ve deneme APK'sı üretildi, rehber tamamlandı (`panel/ANDROID-APK-REHBERI.md`).
- [ ] APK telefonda açılıp denenecek (giriş, yükleme, dekont seçme, WhatsApp, bağlantı yok sayfası).
- [x] Uygulamaya CSV/dekont indirme ve makbuz yazdırma eklendi (`cp-19`, APK 1.1); telefonda denenmedi.
- [x] Site cp-19 kodunu içeren sürümle yayında (`c36b0f4`).
- [ ] Yayın için imza anahtarı (kullanıcı üretir, depoya girmez) ve Play Store kuralları.
- [x] Canlı site güncel depoya bağlandı ve yayınlandı (`c36b0f4`, 2026-12-24); main dalına her gönderim artık canlıya çıkar.
- [x] Vercel ortam değişkenleri eklendi, site Neon ile yeniden yayınlandı (2026-12-30).
- [x] İlk yönetici hesabı açıldı, canlıda giriş yapıldı; genel bakış, yurtiçi, uluslararası, bakiye, işlemler, raporlar, işlem takip ve ayarlar sayfaları açılıyor (2026-12-30). Dijital sayfası ve yazma işlemleri canlıda denenmedi.

## Referans Görseller Envanteri (2026-12-31)
- [x] Oturum açık referans site (`https://newsystem.asyatelecom.net`) salt okunur tarandı; **135 görsel** yerel `referans-gorseller/` klasörüne kaydedildi (`ekranlar/`: 22 ekran görüntüsü, `ui-ve-ulkeler/`: 20 UI/bayrak/banner, `operator-ve-uygulamalar/`: 93 operatör/eSIM/oyun/sosyal ikon; 0 hata). Tam liste: `referans-gorseller/ENVANTER.md`.
- [x] Telif ve hesap verisi gizliliği için `referans-gorseller/` `.gitignore` içine eklendi (GitHub'a itilmez, yalnız yerel ajan referansı olarak durur).
- [ ] `https://web.bestkontor.com/panel` tarayıcıda oturum açılmadığı için yalnız giriş ekranı incelendi; oturum açılırsa aynı klasöre eklenebilir.
- [ ] cp-23..cp-30 denetimi (2026-12-31): DUZELT, ayrıntı yerel KALAN-BAKIYELER.md.
