import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

// Ortak arayüz: kodun kullandığı pool.query / pool.connect / client.query / client.release / pool.end
export interface DbResult {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rows: any[];
  rowCount: number | null;
}
export interface DbClient {
  query(text: string, params?: unknown[]): Promise<DbResult>;
  release(): void;
}
export interface DbPool {
  query(text: string, params?: unknown[]): Promise<DbResult>;
  connect(): Promise<DbClient>;
  end(): Promise<void>;
}

// YEREL MOD: DB_MODE=local (.env OKUNMAZ) ya da DATABASE_URL yokken LOCAL_DB=1.
// Neon modu aynen eski davranışı korur.
let local = process.env.DB_MODE === 'local';
if (!local) {
  require('dotenv/config');
  if (!process.env.DATABASE_URL && process.env.LOCAL_DB === '1') local = true;
}

// -----------------------------------------------------------------------------
// PGlite adaptörü (bellekte, dosyaya yazmaz).
// ÖNEMLİ SINIR: PGlite tek bağlantıdır. Ayrı client'ların BEGIN..COMMIT blokları
// iç içe geçmesin diye bir mutex kullanılır: BEGIN mutex'i alır, COMMIT/ROLLBACK
// (ya da release) bırakır. Sonuç: transaction'lar tamamen SIRALI çalışır; satır
// kilidi beklemesi / SKIP LOCKED atlaması / gerçek eşzamanlılık YOKTUR. Bu yüzden
// eşzamanlılık testleri burada yalnız "sıralı çalıştırınca sonuç doğru mu" diye
// sınanır; gerçek kilit davranışı yalnız Neon'da anlamlıdır.
// Kısıt: bir transaction içindeyken aynı anda pool.query() çağırmak kilitlenir
// (bu kodda yapılmıyor).
// -----------------------------------------------------------------------------
class Mutex {
  private tail: Promise<void> = Promise.resolve();
  acquire(): Promise<() => void> {
    let release!: () => void;
    const next = new Promise<void>((r) => (release = r));
    const prev = this.tail;
    this.tail = prev.then(() => next);
    return prev.then(() => release);
  }
}

// Üretimde bellek DB'si hiç kullanılmaz (DB_MODE/LOCAL_DB yanlışlıkla ayarlansa da): veriler kaybolurdu.
// Denetim yükleme anında değil her kullanımda: `next build` modülü yükler ama sorgu çalıştırmaz.
function assertNotProduction(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Yerel (bellek içi) veritabanı üretimde kullanılamaz: DATABASE_URL tanımlayın, DB_MODE/LOCAL_DB ayarlarını kaldırın.');
  }
}

function createLocalPool(): DbPool {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PGlite } = require('@electric-sql/pglite') as typeof import('@electric-sql/pglite');
  const dbPromise = PGlite.create(); // yalnız bellek
  const mutex = new Mutex();

  async function run(text: string, params?: unknown[]): Promise<DbResult> {
    const db = await dbPromise;
    // Parametresiz çağrı: çok ifadeli SQL (setup) için exec; sonuncunun sonucu döner
    if (!params || params.length === 0) {
      const results = await db.exec(text);
      const last = results[results.length - 1];
      const rows = (last?.rows ?? []) as DbResult['rows'];
      return { rows, rowCount: Math.max(last?.affectedRows ?? 0, rows.length) };
    }
    const r = await db.query(text, params as unknown[]);
    const rows = r.rows as DbResult['rows'];
    return { rows, rowCount: Math.max(r.affectedRows ?? 0, rows.length) };
  }

  const isBegin = (t: string) => /^\s*(BEGIN|START\s+TRANSACTION)\b/i.test(t);
  const isEnd = (t: string) => /^\s*(COMMIT|ROLLBACK|END)\b/i.test(t);

  return {
    async query(text, params) {
      assertNotProduction();
      const rel = await mutex.acquire();
      try {
        return await run(text, params);
      } finally {
        rel();
      }
    },
    async connect() {
      assertNotProduction();
      let held: (() => void) | null = null;
      return {
        async query(text: string, params?: unknown[]) {
          if (held) {
            try {
              return await run(text, params);
            } finally {
              if (isEnd(text)) {
                const h = held;
                held = null;
                h();
              }
            }
          }
          const rel = await mutex.acquire();
          if (isBegin(text)) {
            held = rel;
            try {
              return await run(text, params);
            } catch (e) {
              held = null;
              rel();
              throw e;
            }
          }
          try {
            return await run(text, params);
          } finally {
            rel();
          }
        },
        release() {
          // Açık transaction kaldıysa geri al ve mutex'i bırak
          if (held) {
            const h = held;
            held = null;
            run('ROLLBACK').catch(() => undefined).finally(h);
          }
        },
      };
    },
    async end() {
      // Bellek DB tek süreçte paylaşılır (setup + validate + recover-test); kapatma yok.
    },
  };
}

function createNeonPool(): DbPool {
  // Node.js ortamında WebSocket tabanlı transaction ve FOR UPDATE kilidi için zorunludur
  neonConfig.webSocketConstructor = ws;
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL .env dosyasında tanımlı değil.');
  }
  return new Pool({ connectionString: process.env.DATABASE_URL }) as unknown as DbPool;
}

export const isLocalDb = local;
// globalThis önbelleği: Next.js gibi aynı modülü birden çok kez yükleyen çalışma zamanlarında
// (route/instrumentation ayrı paketleri) tek bellek DB / tek pool paylaşılsın. Tek yüklemede davranış aynı.
const g = globalThis as typeof globalThis & { __topupPool?: DbPool };
export const pool: DbPool = (g.__topupPool ??= local ? createLocalPool() : createNeonPool());
