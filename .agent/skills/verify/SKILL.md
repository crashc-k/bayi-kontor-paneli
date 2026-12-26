---
name: verify
description: Paneli gerçekten çalıştırıp akışları uçtan uca dener (yerel bellek DB + simülasyon sağlayıcı). Panelde ya da neon-topup-test'te davranış değişince, "bitti" demeden önce ve "çalışıyor mu dene" denince kullan. Typecheck, lint, birim test ve rapor için degisiklik-kontrol skill'ine bak.
---

# Verify: uygulama ayaktayken akış denemesi

Statik kontrol (typecheck, lint, birim test, risk sınıfı, rapor) burada yapılmaz; `degisiklik-kontrol` skill'ine bak.

Kanonik kaynak `.claude/skills/verify/`; `.agent/skills/verify/` KOPYASIDIR. Değişiklik `.claude` tarafında yapılır, sonra kopyalanır.

## Kurallar
- Yalnız yerel PGlite (bellek) ve simülasyon sağlayıcı. Canlı siteye istek yok.
- `.env*` dosyalarını okuma, yazdırma, kopyalama.
- Sunucuyu yalnız bu script ile aç. `npm run dev` ve `.claude/launch.json` (3200) `.env` yükleyebilir; verify için kullanma, kullanıcının sunucusuna dokunma.
- Akış gerçek bir hata bulursa düzeltmeden önce raporla. KALDI ya da ATLANDI varken "çalışıyor" yazma.

## 1. Akış denemesi (proje kökünden)

Gerekirse önce `npm ci` (`panel` ve `neon-topup-test`).

```
node .claude/skills/verify/scripts/verify.mjs
```

- Sağlık, hatalı giriş, bayi girişi, paketler, yükleme ve bakiye, idempotency, iade, yetersiz bakiye, havale bildirimi ve admin onayı, yetki, bakiye = ekstre.
- Her kontrol GEÇTİ/KALDI basar. Çıkış 0 = hepsi geçti ve temizlik tamam; 1 = KALDI/ATLANDI ya da temizlik hatası; 2 = güvenli sunucu kanıtlanamadı (yazma yapılmadı).
- Güvenlik: script `.env*` dosyalarını sunucu sürecine "yok" gösterir, `/api/health` `db=local` ve sağlayıcıların bağlı olmadığını doğrulamadan para akışına geçmez.
- Aynı çalışma kopyasında aynı anda tek verify koşar. Dev derlemesi kullanılır; `npm run build` denenmez.

Yeni uç ya da para akışı eklendiyse script'e kontrol ekle (`CHECKS` listesine ad + `flows` içine adım).

## 2. Ekran denemesi (arayüz ya da ekranın kullandığı davranış değiştiyse)

Arka planda başlat:

```
node .claude/skills/verify/scripts/verify.mjs --serve
```

Çıktıdaki `AÇIK http://localhost:<port>` adresini tarayıcı aracıyla aç. Demo bilgileri giriş sayfasındaki dev kutusunda. Yalnız değişen yere bak:

| Değişen | Sayfa | Neye bakılır |
|---|---|---|
| Giriş, oturum | `/login` | hatalı şifre uyarısı, girişten sonra `/`, çıkış |
| Yükleme, paket | `/domestic`, `/international`, `/digital` | paket seç, numara gir, onayla; sonuç mesajı ve üstteki bakiye |
| İşlemler | `/transactions`, `/status` | yeni işlem, durum, ayrıntı çekmecesi |
| Bakiye | `/wallet` | havale bildirimi "bekliyor" görünür, ekstre ve toplamlar |
| Admin onay | `/wallet` (admin ile) | bekleyen talebi onayla, bayiye dönüp bakiyeye bak |
| Rapor, ayar | `/reports`, `/settings` | admin/bayi farkı |

Her bakılan sayfada:
- Telefon (390 px) ve masaüstü (1440 px): taşma, kesilen yazı, erişilemeyen düğme.
- Konsolda hata, ağda beklenmeyen 4xx/5xx.

Bitince çıktıdaki `dur` dosyasını oluştur (`touch "<yol>"`); script sunucuyu kapatıp temizler. Süreci dışarıdan öldürme: temizlik atlanır. Kendiliğinden en geç 30 dakikada kapanır. Yarıda kesilirse `git status` ile `panel/tsconfig.json` ve `panel/AGENTS.md` değişmiş mi bak.

## 3. Rapor

Komut, ağaç kodu (`git rev-parse --short HEAD^{tree}`), SONUÇ satırı ve bakılan sayfalar. Denenmeyenleri açıkça yaz:
- gerçek Neon veritabanı (satır kilidi, eşzamanlılık; PGlite işlemleri sıraya dizer)
- gerçek sağlayıcı (Reloadly, Best Kontör, Asia Telecom)
- telefonda APK (Capacitor)
- üretim derlemesi ve canlı ortam
- 2FA, cron mutabakatı, iade/reddetme uçları (script kapsamı dışında)
- ekran denemesi yapılmadıysa "ekranda bakılmadı"
