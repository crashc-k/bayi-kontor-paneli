import "./env"; // db.ts'ten ÖNCE: DB modunu belirler
import { pool, isLocalDb } from "@shared/db";
import { setup } from "@shared/setup";
import { seedPanelData, DEALER_EMAIL } from "./seed";

export { pool, isLocalDb };

type G = typeof globalThis & { __panelReady?: Promise<string> };
const g = globalThis as G;

// Tek seferlik kurulum (hot-reload / çoklu modül örneğinde tekrar çalışmaz). Test bayisinin userId'sini döner.
// Üretimde bellek DB'ye sessizce düşmek yok: veriler kaybolurdu.
export function assertDbConfigured(): void {
  if (process.env.NODE_ENV === "production" && (!process.env.DATABASE_URL || isLocalDb)) {
    const msg = !process.env.DATABASE_URL
      ? "DATABASE_URL tanımlı değil: üretimde bellek içi veritabanı kullanılmaz."
      : "DB_MODE/LOCAL_DB yerel veritabanını seçiyor: üretimde bellek içi veritabanı kullanılmaz.";
    console.error(`[db] ${msg}`);
    throw new Error(msg);
  }
}

export async function ensureReady(): Promise<string> {
  assertDbConfigured();
  if (!g.__panelReady) {
    g.__panelReady = (async () => {
      await setup({ keepOpen: true });
      if (isLocalDb) await seedPanelData(); // örnek veri yalnız yerel modda
      const r = await pool.query(`SELECT id FROM users WHERE email = $1`, [DEALER_EMAIL]);
      if (r.rowCount === 0) throw new Error("test bayisi bulunamadı");
      return r.rows[0].id as string;
    })().catch((e) => {
      g.__panelReady = undefined; // başarısızsa sonraki istek yeniden dener
      throw e;
    });
  }
  return g.__panelReady;
}

// Prototip kimlik: sabit test bayisi, gerçek auth yok.
export async function currentUserId(): Promise<string> {
  return ensureReady();
}
