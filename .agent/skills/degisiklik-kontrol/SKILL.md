---
name: degisiklik-kontrol
description: Dosya değişikliklerini kontrol eder. "dosya değişikliklerini kontrol et" denince, checkpoint öncesi ya da sonrası, ya da bir ajan işini bitirince kullan. Son cp-* etiketinden bu yana değişenleri risk sınıfına ayırır, typecheck/test koşar, dört komşu ve para değişmezlerini denetler, KONTROL-RAPORU.md üretir ve somut öneri sunar. Kodu değiştirmez.
---

# Değişiklik kontrol

Ajan-bağımsız: yalnız kabuk komutları ve Node gerekir. Kanonik kaynak `.claude/skills/degisiklik-kontrol/`; `.agent/skills/degisiklik-kontrol/` (Antigravity) onun KOPYASIDIR. Değişiklik yalnız `.claude` tarafında yapılır, sonra kopyalanır.

## Kurallar
- Skill kodu değiştirmez; commit, etiket, push atmaz; yalnız önerir.
- ASLA önerme: `reset --hard`, force push, `rebase`, `clean -fd`, `stash`.
- `.env*` içeriğini okuma; yalnız ad ve izleme durumuna bak.
- Aynı kodda (aynı ağaç kodu) aynı testi ikinci kez koşma. Script bunu kendisi atlar.

## Adımlar

1. Mekanik kısmı çalıştır (proje kökünden):
   ```
   node .claude/skills/degisiklik-kontrol/scripts/kontrol.mjs [--hizli] [--panel-build] [--tum]
   ```
   - `--hizli`: yalnız typecheck (test:local, lint, build atlanır).
   - `--panel-build`: panel için uzun `npm run build` da koşar (varsayılan atlanır).
   - `--tum`: kod klasörü değişmemiş olsa da tüm kontrolleri koşar.
   - Script: son `cp-*` etiketini bulur (`git describe --tags --abbrev=0 --match "cp-*"`), ondan bu yana değişenleri ve izlenmeyenleri listeler, risk sınıfına ayırır, gizli desen taraması yapar, ilgili klasörde `neon-topup-test` (typecheck, test:local) ve `panel` (typecheck, lint, isteğe bağlı build) koşar, `KONTROL-RAPORU.md` yazar. Çıkış kodu 0 = test yeşil ve bayrak yok; 1 = kalan test ya da kırmızı bayrak.
2. `KONTROL-RAPORU.md` dosyasını oku. "AJAN DOLDURACAK" yazan yerleri sen doldur (3-5).
3. Risk sınıfı:
   - R3: para, ledger, kilit (topupService, recovery, features, setup şeması, deposit uçları). Satır satır oku.
   - R2: sıradan kod. R1: içerik/stil.
   - Kırmızı bayrak (anahtar, token, bağlantı dizesi, izlenen `.env`): her şeyin önüne al.
4. Dört komşu, her değişen dosya için:
   - Kim kullanıyor? (`git grep -n "<ad>"`)
   - İkizi nerede? Aynı hata/desen başka yerde var mı?
   - Karşı parça güncellendi mi? (yaz/oku, aç/kapa, şema/sorgu, uç/arayüz)
   - Sessiz hata başarı gibi görünüyor mu? (yutulan catch, boş dönüş, "ok" dönen hata)
5. Para değişmezleri (R3 dosya değiştiyse):
   - bakiye = ledger toplamı
   - çift iade ve çift onay yok
   - idempotency anahtarı her yazma yolunda
   - kilit sırası: işlem satırı, sonra cüzdan
   - tekrarlayan istek ve çift toparlama aynı sonucu verir
6. Raporu doldur:
   - Özet (en çok 5 satır)
   - Bulgular: ciddiyet sırasıyla, `dosya:satır`
   - ÖNERİLER: somut, sıralı, kimin yapacağı (şef / geliştirici / denetçi)
   - ACIK-ISLER.md'ye eklenecek maddeler
7. Checkpoint önerisi (rapordaki komut şablonu; çalıştıran şef):
   - Yalnız testler yeşil ve açık bulgu yoksa öner.
   - Kimlik: `git -c user.name=... -c user.email=... commit ...` ve `tag -a cp-N-ad`.
   - Geri alma: `git checkout <etiket> -- .`

## Rapor biçimi (`KONTROL-RAPORU.md`, proje kökü, her seferinde üzerine yazılır, .gitignore'da)
Özet; Değişen dosyalar + risk sınıfı; Test sonuçları (komut + ağaç kodu + sonuç); Bulgular; ÖNERİLER; ACIK-ISLER.md eklemeleri.

## Dürüstlük
Koşamadığın ya da görmediğin şeyi "geçti" yazma. Çıkış kodunu görmediysen "çıkış kodunu görmedim" yaz.
