// DB modunu db.ts yüklenmeden ÖNCE belirler. .env okunmaz/oluşturulmaz (db.ts local modda dotenv'i çağırmaz).
// DATABASE_URL varsa Neon modu; yoksa bellek içi PGlite.
// Üretimde DATABASE_URL yoksa burada fırlatılmaz (`next build` modülleri yükler); çalışma anında
// ensureReady() içindeki assertDbConfigured() isteği açık hatayla durdurur.
if (!process.env.DATABASE_URL) process.env.DB_MODE = "local";
export {};
