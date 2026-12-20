# Bayi Kontör Paneli (prototip)

Next.js (App Router) + TypeScript + Tailwind. Sunucu mantığı `../neon-topup-test` servislerini aynen kullanır
(`@shared/*` takma adı, `next.config.ts` içinde `turbopack.root` + `experimental.externalDir`).

## Çalıştırma
    npm install
    npm run dev          # http://localhost:3000
    npx tsc --noEmit     # tip kontrolü (Windows'ta `npx tsc` sarmalayıcısı çökerse: node node_modules/typescript/bin/tsc --noEmit)

- Varsayılan: `DB_MODE=local` (bellek içi PGlite, her açılışta sıfırdan). `.env` okunmaz/oluşturulmaz.
- `DATABASE_URL` tanımlıysa Neon modu (örnek veri eklenmez; yalnız setup çalışır).
- Açılışta (`src/instrumentation.ts`) setup + örnek veri bir kez çalışır: test bayisi, TR operatörleri, uluslararası paketler, ~25 geçmiş işlem.

## Kimlik (prototip)
Gerçek auth YOK. Tüm istekler sabit test bayisi adına çalışır: `test-bayi@panel.local`.

## Simülasyon
Varsayılan: başarı. Hata/timeout demosu için yalnız `NODE_ENV != production` iken `x-demo-mode: SUCCESS|FORCE_FAIL|FORCE_TIMEOUT`
başlığı kabul edilir. Gövdeden simülasyon/test kancası alınmaz.

## API (hata biçimi: `{ "error": { "code", "message" } }`, 4xx)
- GET  /api/dashboard -> `{balance, currency, todayVolume, pendingCount, successRate|null, last7Days[{day,volume,count}]}`
- GET  /api/packages?type=domestic|international&country=PK&operator=jazz -> `{packages[{id,type,countryCode,operator,title,price}]}`
- POST /api/topup `{packageId, phone, idempotencyKey}` -> `{duplicate, transaction{id,status,provider_ref,error_message,amount}}`; durum SUCCESS | FAILED (iadeli) | UNKNOWN_PENDING. TR: `05XXXXXXXXX`; yurt dışı: E.164 (`+92...`)
- GET  /api/transactions?status&from&to&phone&limit(1-200)&offset[&format=csv] -> `{transactions[], limit, offset, hasMore}`; csv = dosya indirme (en çok 5000 satır)
- GET  /api/wallet/statement?from&to&limit&offset -> `{entries[{id,entry_type,amount,balance_after,transaction_id,created_at,note}], totals{credit,debit,refund,total_entries}}`
- POST /api/wallet/deposit `{amount, bankReference, idempotencyKey}` -> `{duplicate, ledgerId, amount, balanceAfter}` (prototip: anında bakiyeye işler)
- POST /api/admin/reconcile `{pendingOlderThanMinutes?>=2, limit?, providerMode?: SUCCESS|FAILED|UNKNOWN}` -> rapor (yalnız yerel DB / dev)
- POST /api/admin/refund `{transactionId, reason}` -> `{transactionId, status, changed}` (yalnız yerel DB / dev; SUCCESS işlem 409)

Hata kodları: 400 INVALID_*, 402 INSUFFICIENT_BALANCE, 404 *_NOT_FOUND, 409 IDEMPOTENCY_* / TRANSACTION_NOT_*, 403 ADMIN_DISABLED, 500 INTERNAL_ERROR.
Sayfa yer tutucuları: `/`, `/topup`, `/transactions`, `/wallet` (arayüz ayrı ajan).

## Güncellemeler (eksikler kapatma turu)
- `/api/packages` cevabına `category` (VOICE|SMS|DATA|MIXED|TOPUP|null; null = "Diğer").
- `/api/transactions`: satırlara `operator`, `country`, `refunded`; süzgeçler `operator`, `refunded=1|0`, `status=A,B,C`; CSV aynı süzgeçlerle çalışır.
- `GET /api/transactions/{id}` -> `{transaction, events[{status,note,created_at}], eventsDerived}` (transaction_events tablosu).
- `POST /api/wallet/deposit`: aynı banka referansı (büyük/küçük harf duyarsız) farklı anahtarla gelirse 409 `DUPLICATE_BANK_REFERENCE`.
- `POST /api/admin/reconcile`: boş gövde serbest, bozuk JSON 400.
- Testler: `npm run test:seed` (seed ledger zinciri, olaylar, kategoriler), `npm run lint`, `npm run typecheck`; paylaşılan servisler için `neon-topup-test: npm run test:local`.
- İkinci dev sunucusu için: `NEXT_DIST_DIR=.next-3300 npx next dev -p 3300`.
- Bayraklar: `public/flags/*.svg` (flag-icons 7.9.0, MIT, telif: Panayiotis Lipiridis; lisans `public/flags/LICENSE-flag-icons.txt`).
