# Tasarım yönü: "Muhasebe defteri"

- Ton: sakin, düz, yoğun bilgi. Gradyan, cam efekti, renkli gölge yok. Ayrım 1px çizgi ve yüzey tonuyla yapılır.
- Renk (CSS değişkeni, `globals.css`): nötr taban taş grisi (stone); tek vurgu koyu petrol yeşili
  (`--accent` #0f5f57 açık / #3fb8a6 koyu). Durumlar renk + ikon + metinle verilir, yalnız renkle verilmez.
- Durum renkleri: başarılı yeşil-mavi (#0a6e5c), işlemde amber (#9a5b00), hata kırmızı (#b42318), iade gri-mavi.
  Koyu temada aynı tonların açık sürümü; metin/zemin kontrastı en az 4.5:1.
- Grafik paleti renk körü dostu (Okabe-Ito): hacim çubuğu #0072b2, adet çizgisi #e69f00.
- Tipografi: Geist (latin-ext, Türkçe karakter) arayüz; Geist Mono yalnız referans/ID. Para tutarları
  `tabular-nums`, sağ hizalı, tr-TR biçimi (1.234,56 ₺). Ölçek: 12 / 14 (gövde) / 16 / 20 / 28 (KPI).
- Boşluk: 4px ızgara; kart iç boşluğu 16-20px, bölümler arası 24px. Köşe yarıçapı 8px (rozet 999px).
- Yerleşim: sol sidebar 240px (daraltılınca 64px, yalnız ikon), üst çubuk 56px: bakiye, arama, bildirim,
  tema. Mobilde sidebar çekmeceye dönüşür. İçerik en çok 1280px.
- Bileşen dili: kart = yüzey + 1px çizgi; birincil düğme dolu vurgu rengi, ikincil çizgili; odak halkası
  2px vurgu rengi (her zaman görünür). Tablolar sıkı satır, zebra yok, üzerine gelince yüzey tonu.
- Modal ve çekmece: yerli `<dialog>`; Esc ile kapanır, odak içeride kalır.
- Durumlar: her veri bloğunda iskelet (yükleniyor), açıklamalı boş durum, yeniden dene düğmeli hata.
- Dil: metinler `src/i18n/dict.ts` içinde (TR varsayılan, EN anahtar eşi). Sayfada sabit metin yazılmaz.
