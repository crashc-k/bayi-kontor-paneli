# Yol Haritası ve Checkpoint Planı (Seçilen Özellikler)

**Durum:** Planlama tamamlandı — henüz kodlamaya başlanmadı.  
**Başlangıç Checkpoint:** `cp-10-neon-baglantisi` (`5d39521`)  
**Kural:** Her aşama bitince `node .claude/skills/degisiklik-kontrol/scripts/kontrol.mjs --panel-build` + `panel/npm run test:seed` çalıştırılır, yeşilse etiketlenip bir sonraki aşamaya geçilir. Sorun çıkarsa `git checkout <etiket> -- .` ile dönülür.

---

## Sıralama Mantığı
Önce **güvenlik ve operasyon temeli** (hata/kaçak riskini kapatır) → sonra **kâr ve raporlama** (ayrı `/reports` paneli) → sonra **bayi hızı ve satış artırıcılar** → en son **işlem aşama ekranı, çevrimdışı koruma ve Android APK** paketlemesi (uygulama en stabil hâliyle paketlensin).

---

## Checkpoint Sırası (`cp-11` → `cp-16`)

### `cp-11-operasyon-ve-guvenlik` (1. Öncelik — Başlangıç Noktası)
| Kod | Özellik | Kapsam / Not |
|---|---|---|
| **2.2** | Havale reddetme arayüzü & dekont | `[x]` `cp-11-somut-eksikler` — `wallet/page.tsx` Reddet (gerekçeli) + dekont yükleme (PNG/JPG/WEBP/PDF ≤300 KB) |
| **2.4** | Yönetici işlem günlüğü (Audit Log) | Onay, red, manuel iade ve yeni kullanıcı açma hareketlerini `admin_audit_logs` tablosuna kimin/ne zaman/neden yaptığıyla kalıcı kaydet |
| **2.1** | Otomatik mutabakat zamanlayıcısı (Cron) | `[x]` `cp-11-somut-eksikler` — `GET/POST /api/cron/reconcile` (`CRON_SECRET`) + `panel/vercel.json` (her 5 dk) |
| **2.6** | Canlı sağlayıcı durum ekranı | `[x]` `cp-11-somut-eksikler` — Ayarlar'da `GET /api/admin/providers` canlı bağlı/ayarlanmadı durumu |

### `cp-12-giris-guvenlik-ve-kur`
| Kod | Özellik | Kapsam / Not |
|---|---|---|
| **2.5** | 2FA & kalıcı giriş koruması | Kalıcı DB deneme sınırı `[x]` (`login_attempts`, `cp-11-somut-eksikler`); yönetici 2FA (TOTP) sırada |
| **1.4** | Döviz & kur bazlı otomatik fiyatlandırma | Yurt dışı paket maliyetlerini güncel kura göre otomatik TL satış fiyatına çevirme ve marj koruma |

### `cp-13-raporlama-ve-finans`
| Kod | Özellik | Kapsam / Not |
|---|---|---|
| **5.1** | Operatör & bayi kârlılık analizi (**ayrı sayfa**) | **Yeni `/reports` (Raporlar & Kârlılık)** paneli: operatör, ülke, kategori ve bayi bazında net kâr grafiği ve özet kartlar |
| **5.2** | Düşük bakiye & günlük özet alarmı | Eşik altı bakiye uyarısı (uygulama içi panelde) + gün sonu ciro özeti |
| **5.3** | Hafif e-Fatura / e-Arşiv taslağı | Ağır entegrasyon yerine mevcut `OZEL_MATRAH` / `KDV_20` / `YURTDISI` etiketleriyle tek tıkla hazır taslak (JSON/CSV) üretimi |
| **5.4** | Süzgeç sadeleştirme & anlık ekstre indir | Çakışan "Hatalı / İade edildi" süzgecini teke indir + kenarda **İndir** butonu (sunucuda önceden dosya tutulmadan, basıldığı anda bellekte oluşturulup indirilen ekstre) |

### `cp-14-bayi-hizi-ve-satis`
| Kod | Özellik | Kapsam / Not |
|---|---|---|
| **3.1** | Favori numaralar & hızlı tekrar | Sık yükleme yapılan numaraları kaydetme ve tek tıkla aynı paketi tekrar yükleme |
| **3.2** | WhatsApp & PDF makbuz paylaşımı | İşlem detay çekmecesinden müşteriye tek tıkla WhatsApp paylaşım metni / PDF makbuz |
| **3.4** | Numaradan otomatik operatör algılama | Numara yazıldığında ülke ve öneke göre operatörü otomatik seçip paketleri listeleme |
| **3.5** | E-Pin kodu kopyalama & müşteriye SMS | Dijital/e-pin satışlarında tek tıkla kod/ID kopyalama ve müşteriye gönderim şablonu |

### `cp-15-islem-takip-ve-cevrimdisi`
| Kod | Özellik | Kapsam / Not |
|---|---|---|
| **4.1** | **Uygulama içi işlem aşamaları sayfası** | Push bildirimi **değil**; uygulama içinde ayrı/belirli bir ekranda (`İşlem Takip` veya `/status`) yükleme/havale aşamalarının canlı adım adım görünümü |
| **4.3** | Çevrimdışı durum uyarısı | İnternet koptuğunda çift tıklama / hatalı işlem önleyen net çevrimdışı uyarı bandı |

### `cp-16-android-apk`
| Kod | Özellik | Kapsam / Not |
|---|---|---|
| **4.2** | Android uygulaması (Capacitor APK) | Stabil web/PWA sürümünü Android APK olarak paketleme ve kurulum rehberi |

---

## Sözlük (Kısa Hatırlatma)
- **`UNKNOWN_PENDING` (Sonucu belirsiz — bekleniyor):** Sağlayıcıdan zamanında net cevap gelmediğinde (zaman aşımı / ağ kopması) işlem bu duruma alınır. Kontör yüklenmiş olabileceğinden **para hemen iade edilmez**; sonraki kontrolde kesin sonuca göre ya "Başarılı" yapılır ya da "İade edildi" olarak para geri yatar.
- **Tüm ajanlar için:** Bir aşamaya başlamadan önce `git tag -l` ile son `cp-*` etiketine bak, bitirince kontrol scriptini koş, temizse yeni `cp-*` etiketiyle kaydet ve bu dosyada ilgili satırın yanına `[x]` ekle.
