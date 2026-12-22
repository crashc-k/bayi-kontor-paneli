# Açık işler (2026-12-20)

Karar: banka referansı benzersizliği **bayi başına** kalır (kullanıcı kararı). Kod değişikliği gerekmiyor.

- [ ] Eşzamanlılık testleri (çift istek, çift toparlama, çift onay) gerçek Neon'da bir kez koşulacak (yerel PGlite sıralı çalışır).
- [ ] Admin uçlarına gerçek kimlik doğrulama/yetki (şu an yalnız requireDevOrLocal; yerel DB modunda üretimde de açık).
- [ ] Toparlama (reconcile) için zamanlayıcı yok; elle ya da dışarıdan tetikleniyor.
- [ ] Bakiye sayfasındaki "Onay bekliyor" kartı ve mobil/bayrak görünümü ekranda doğrulanmadı.
- [ ] "Hatalı" ve "İade edildi" süzgeçleri aynı sonucu veriyor; birini kaldırmak kararı bekliyor.
- [ ] Eski veritabanında küçük harfli çift banka referansı varsa setup.ts upper() indeksini kuramaz.
- [ ] Avenox Beyin kasası (G:) okunamadı; sürücü bağlanınca kasa kuralları uygulanacak.
- [ ] Sağlayıcı adaptörleri (Best Kontör, Asia Telecom) gerçek API yerine simülasyon.

## cp-2..cp-8 denetimi (2026-12-22, DUZELT), canlıdan önce kapanacak
- [ ] Üretimde sağlayıcısı olmayan satış simülasyonla SUCCESS oluyor (topupService.ts:143).
- [ ] admin/deposits listeleme ve reddetmede requireAdmin yok.
- [ ] DATABASE_URL yoksa üretimde bilinen admin şifresiyle açılıyor.
- [ ] Üretimde yönetici/bayi hesabı oluşturma yolu yok; YAYIN-REHBERI yanlış.
- [ ] Reloadly: belirsiz yanıtta iade; durum sorgusu toparlamaya bağlı değil.
- [ ] Girişte deneme sınırı yok.
- [x] Özel GitHub deposu: https://github.com/crashc-k/bayi-kontor-paneli (2026-12-22).
