// DB modunu db.ts yüklenmeden ÖNCE belirler. .env okunmaz/oluşturulmaz (db.ts local modda dotenv'i çağırmaz).
// DATABASE_URL varsa Neon modu; yoksa bellek içi PGlite.
if (!process.env.DATABASE_URL) process.env.DB_MODE = "local";
export {};
