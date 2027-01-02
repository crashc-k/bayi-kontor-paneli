import { pool } from "@shared/db";
import { hashPassword } from "./auth";

export const DEALER_EMAIL = "test-bayi@panel.local";
export const ADMIN_EMAIL = "admin@panel.local";

// provider, ülke, operatör, dış paket id, başlık, maliyet, satış, kategori
type Cat = "VOICE" | "SMS" | "DATA" | "MIXED" | "TOPUP" | "EPIN";
const PACKAGES: [string, string, string, string, string, number, number, Cat][] = [
  // Yurt içi (TR)
  ["BEST_KONTOR", "TR", "Turkcell", "TCELL_40TL", "Turkcell 40 TL Yükleme", 38, 40, "TOPUP"],
  ["BEST_KONTOR", "TR", "Turkcell", "TCELL_100TL", "Turkcell 100 TL Yükleme", 95, 100, "TOPUP"],
  ["BEST_KONTOR", "TR", "Turkcell", "TCELL_500DK", "Turkcell 500 Dk Konuşma Paketi", 54, 60, "VOICE"],
  ["BEST_KONTOR", "TR", "Turkcell", "TCELL_10GB", "Turkcell 10 GB İnternet Paketi", 66, 72, "DATA"],
  ["BEST_KONTOR", "TR", "Vodafone", "VODA_50TL", "Vodafone 50 TL Yükleme", 47.5, 50, "TOPUP"],
  ["BEST_KONTOR", "TR", "Vodafone", "VODA_100TL", "Vodafone 100 TL Yükleme", 95, 100, "TOPUP"],
  ["BEST_KONTOR", "TR", "Vodafone", "VODA_1000SMS", "Vodafone 1000 SMS Paketi", 23, 26, "SMS"],
  ["BEST_KONTOR", "TR", "Vodafone", "VODA_KARMA", "Vodafone Karma 5 GB + 300 Dk + 250 SMS", 84, 90, "MIXED"],
  ["BEST_KONTOR", "TR", "Türk Telekom", "TT_50TL", "Türk Telekom 50 TL Yükleme", 47.5, 50, "TOPUP"],
  ["BEST_KONTOR", "TR", "Türk Telekom", "TT_100TL", "Türk Telekom 100 TL Yükleme", 95, 100, "TOPUP"],
  ["BEST_KONTOR", "TR", "Türk Telekom", "TT_15GB", "Türk Telekom 15 GB İnternet Paketi", 76, 82, "DATA"],
  // TR Alt Operatörler (BİMcell & PTTcell)
  ["BEST_KONTOR", "TR", "BİMcell", "BIMCELL_50TL", "BİMcell 50 TL Yükleme", 47.5, 50, "TOPUP"],
  ["BEST_KONTOR", "TR", "BİMcell", "BIMCELL_100TL", "BİMcell 100 TL Yükleme", 95, 100, "TOPUP"],
  ["BEST_KONTOR", "TR", "BİMcell", "BIMCELL_10GB", "BİMcell 10 GB İnternet Paketi", 64, 70, "DATA"],
  ["BEST_KONTOR", "TR", "PTTcell", "PTTCELL_50TL", "PTTcell 50 TL Yükleme", 47.5, 50, "TOPUP"],
  ["BEST_KONTOR", "TR", "PTTcell", "PTTCELL_100TL", "PTTcell 100 TL Yükleme", 95, 100, "TOPUP"],
  ["BEST_KONTOR", "TR", "PTTcell", "PTTCELL_10GB", "PTTcell 10 GB İnternet Paketi", 65, 71, "DATA"],
  // Uluslararası
  ["ASIA_TELECOM", "PK", "Jazz", "JAZZ_10GB", "Pakistan Jazz 10GB Data", 60, 68, "DATA"],
  ["ASIA_TELECOM", "PK", "Jazz", "JAZZ_VOICE", "Pakistan Jazz 300 Dk Konuşma", 28, 33, "VOICE"],
  ["ASIA_TELECOM", "PK", "Zong", "ZONG_3GB", "Pakistan Zong 3GB Data", 25, 30, "DATA"],
  ["ASIA_TELECOM", "AZ", "Azercell", "AZC_10AZN", "Azerbaycan Azercell 10 AZN", 150, 165, "TOPUP"],
  ["ASIA_TELECOM", "DE", "Telekom DE", "TDE_10EUR", "Almanya Telekom 10 EUR", 330, 360, "TOPUP"],
  ["ASIA_TELECOM", "DE", "Telekom DE", "TDE_MIX", "Almanya Telekom 5 GB + 100 Dk", 280, 305, "MIXED"],
  ["ASIA_TELECOM", "SA", "STC", "STC_20SAR", "Suudi Arabistan STC 20 SAR", 190, 210, "TOPUP"],
  ["ASIA_TELECOM", "AF", "Roshan", "ROSHAN_100AFN", "Afganistan Roshan 100 AFN", 45, 52, "TOPUP"],
  // Dijital Ürünler / E-Pin (Asya Telecom referansı + genişletilmiş oyun kataloğu)
  ["ASIA_TELECOM", "DG", "PUBG Mobile", "PUBG_60UC", "PUBG Mobile 60 UC", 34, 42, "EPIN"],
  ["ASIA_TELECOM", "DG", "PUBG Mobile", "PUBG_325UC", "PUBG Mobile 325 UC", 165, 195, "EPIN"],
  ["ASIA_TELECOM", "DG", "Free Fire", "FF_100DIA", "Free Fire 100 Elmas", 32, 39, "EPIN"],
  ["ASIA_TELECOM", "DG", "Free Fire", "FF_520DIA", "Free Fire 520 Elmas", 155, 185, "EPIN"],
  ["ASIA_TELECOM", "DG", "Valorant VP", "VAL_475VP", "Valorant 475 VP", 115, 139, "EPIN"],
  ["ASIA_TELECOM", "DG", "Valorant VP", "VAL_1000VP", "Valorant 1000 VP", 230, 275, "EPIN"],
  ["ASIA_TELECOM", "DG", "Mobile Legends", "MLBB_86DIA", "Mobile Legends 86 Elmas", 58, 69, "EPIN"],
  ["ASIA_TELECOM", "DG", "Mobile Legends", "MLBB_257DIA", "Mobile Legends 257 Elmas", 168, 199, "EPIN"],
  ["ASIA_TELECOM", "DG", "Roblox", "ROBLOX_400", "Roblox 400 Robux", 165, 195, "EPIN"],
  ["ASIA_TELECOM", "DG", "Roblox", "ROBLOX_800", "Roblox 800 Robux", 320, 379, "EPIN"],
  ["ASIA_TELECOM", "DG", "Steam", "STEAM_10USD", "Steam 10 USD Cüzdan Kodu", 345, 389, "EPIN"],
  ["ASIA_TELECOM", "DG", "Steam", "STEAM_20USD", "Steam 20 USD Cüzdan Kodu", 685, 769, "EPIN"],
  ["ASIA_TELECOM", "DG", "TikTok", "TIKTOK_350", "TikTok 350 Coin", 130, 155, "EPIN"],
  ["ASIA_TELECOM", "DG", "TikTok", "TIKTOK_700", "TikTok 700 Coin", 255, 299, "EPIN"],
  ["ASIA_TELECOM", "DG", "Imo", "IMO_100", "Imo 100 Elmas", 55, 68, "EPIN"],
  ["ASIA_TELECOM", "DG", "Imo", "IMO_500", "Imo 500 Elmas", 260, 310, "EPIN"],
  ["ASIA_TELECOM", "DG", "Bigo Live", "BIGO_100DIA", "Bigo Live 100 Elmas", 65, 79, "EPIN"],
  ["ASIA_TELECOM", "DG", "Bigo Live", "BIGO_500DIA", "Bigo Live 500 Elmas", 310, 369, "EPIN"],
];

// Geçmiş işlem örnekleri: [kaç gün önce, saat, durum]
const PHONES_TR = ["05321112233", "05424445566", "05059998877", "05367771122", "05338884455"];
const PHONES_INTL = ["+923001234567", "+994501234567", "+966501234567", "+93701234567"];
const TARGETS_DG = ["5123456789", "@ornek_yayinci", "imo_445566"];

export async function seedCatalogPackages(): Promise<number> {
  let added = 0;
  for (const p of PACKAGES) {
    const taxType = p[7] === "EPIN" ? "KDV_20" : p[1] === "TR" ? "OZEL_MATRAH" : "YURTDISI";
    const r = await pool.query(
      `INSERT INTO packages (provider_code, country_code, operator_name, external_package_id, title, cost_price, sale_price, category, tax_type)
       SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9
       WHERE NOT EXISTS (SELECT 1 FROM packages WHERE external_package_id = $4)`,
      [...p, taxType]
    );
    added += r.rowCount ?? 0;
  }
  await pool.query(`
    UPDATE packages SET tax_type = 'KDV_20' WHERE category = 'EPIN' AND tax_type IS NULL;
    UPDATE packages SET tax_type = 'OZEL_MATRAH' WHERE country_code = 'TR' AND COALESCE(category, '') <> 'EPIN' AND tax_type IS NULL;
    UPDATE packages SET tax_type = 'YURTDISI' WHERE country_code <> 'TR' AND COALESCE(category, '') <> 'EPIN' AND tax_type IS NULL;
  `);
  return added;
}

export async function seedPanelData(): Promise<void> {
  await seedCatalogPackages();

  const u = await pool.query(`SELECT id FROM users WHERE email = $1`, [DEALER_EMAIL]);
  if (u.rowCount === 0) throw new Error("SEED: test bayisi yok (setup çalışmadı)");
  const userId = u.rows[0].id as string;

  // Yalnız geliştirme/test ortamında demo şifreleri eklenir; üretimde (NODE_ENV=production) ASLA bilinen şifre yazılmaz.
  if (process.env.NODE_ENV !== "production") {
    await pool.query(
      `UPDATE users SET password_hash = $1 WHERE id = $2 AND password_hash IS NULL`,
      [hashPassword(process.env.DEMO_DEALER_PASSWORD || "bayi1234"), userId]
    );
    const adminIns = await pool.query(
      `INSERT INTO users (email, full_name, role, password_hash)
       VALUES ($1, 'Panel Yöneticisi', 'ADMIN', $2)
       ON CONFLICT (email) DO NOTHING
       RETURNING id`,
      [ADMIN_EMAIL, hashPassword(process.env.DEMO_ADMIN_PASSWORD || "admin1234")]
    );
    const adminId =
      (adminIns.rows[0]?.id as string | undefined) ??
      ((await pool.query(`SELECT id FROM users WHERE email = $1`, [ADMIN_EMAIL])).rows[0]?.id as string | undefined);
    if (adminId) {
      await pool.query(
        `INSERT INTO wallets (user_id, currency, balance) VALUES ($1, 'TRY', 0.00) ON CONFLICT (user_id) DO NOTHING`,
        [adminId]
      );
    }
  }

  const existing = await pool.query(`SELECT COUNT(*)::int AS c FROM transactions WHERE user_id = $1`, [userId]);
  if (existing.rows[0].c > 0) return; // zaten tohumlanmış; bakiye/işlemler ezilmez

  const w = await pool.query(`SELECT id, balance::float8 AS balance FROM wallets WHERE user_id = $1`, [userId]);
  const walletId = w.rows[0].id as string;
  const balance = Number(w.rows[0].balance);
  const pk = await pool.query(
    `SELECT id, country_code, sale_price::float8 AS price, cost_price::float8 AS cost, tax_type
     FROM packages WHERE is_active`
  );
  const pkgs = pk.rows as { id: string; country_code: string; price: number; cost: number; tax_type: string | null }[];

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const now = Date.now();
    const at = (daysAgo: number, hour: number) =>
      new Date(now - daysAgo * 86_400_000 - (hour % 24) * 3_600_000).toISOString();

    // Kronolojik, tutarlı ledger: açılış kaydı (setup'ın 100 TL'si) en eskiye çekilir; her satırın
    // balance_after değeri önceki satırdan +/- tutarıdır; son satır = cüzdan bakiyesi.
    const open = await client.query(
      `UPDATE wallet_ledger SET created_at = $2::timestamptz
       WHERE wallet_id = $1 AND transaction_id IS NULL AND idempotency_key IS NULL AND entry_type = 'CREDIT'`,
      [walletId, at(12, 0)]
    );
    if (open.rowCount !== 1) throw new Error("SEED: açılış ledger kaydı beklenen biçimde değil");
    const cents = (x: number) => Math.round(x * 100);
    let bal = cents(balance); // açılış bakiyesi (kuruş)
    const fmt = (c: number) => (c / 100).toFixed(2);

    // Başlangıç bakiye yüklemesi (banka havalesi örneği), 11 gün önce
    bal += 500000;
    await client.query(
      `INSERT INTO wallet_ledger (wallet_id, entry_type, amount, balance_after, idempotency_key, bank_reference, note, created_at)
       VALUES ($1, 'CREDIT', 5000, $2, 'seed-initial-deposit', 'HAVALE-SEED-0001', 'Banka ref: HAVALE-SEED-0001', $3::timestamptz)`,
      [walletId, fmt(bal), at(11, 0)]
    );

    // 25 işlem, eskiden yeniye (zamanlar sıralı, en az 2 dk arayla). Durum: çoğu SUCCESS, 4 FAILED (iadeli),
    // 2 UNKNOWN_PENDING, 1 PENDING
    const N = 25;
    const times: number[] = [];
    for (let i = 0; i < N; i++) {
      const daysAgo = 9 - Math.floor((Math.min(i, 17) * 9) / 18); // 9 .. 1
      times.push(i >= N - 7 ? now - (N - i) * 25 * 60_000 : Date.parse(at(daysAgo, 3 + ((i * 5) % 9))));
    }
    times.sort((x, y) => x - y);
    for (let i = 1; i < N; i++) times[i] = Math.max(times[i], times[i - 1] + 120_000);
    const iso = (ms: number) => new Date(ms).toISOString();

    for (let i = 0; i < N; i++) {
      const created = times[i];
      let status = "SUCCESS";
      if ([4, 11, 17, 21].includes(i)) status = "FAILED";
      if (i === 22 || i === 23) status = "UNKNOWN_PENDING";
      if (i === 24) status = "PENDING";
      const pkg = pkgs[(i * 7) % pkgs.length];
      const phone =
        pkg.country_code === "DG"
          ? TARGETS_DG[i % TARGETS_DG.length]
          : pkg.country_code === "TR"
            ? PHONES_TR[i % PHONES_TR.length]
            : PHONES_INTL[i % PHONES_INTL.length];
      const key = `seed-tx-${String(i + 1).padStart(3, "0")}`;
      const price = cents(pkg.price);
      const cost = cents(pkg.cost);
      const taxType = pkg.tax_type ?? (pkg.country_code === "DG" ? "KDV_20" : pkg.country_code === "TR" ? "OZEL_MATRAH" : "YURTDISI");
      const ref = status === "SUCCESS" ? `REF-${100000 + i * 3571}` : null;
      const err =
        status === "FAILED" ? "INVALID_SUBSCRIBER_NUMBER" : status === "UNKNOWN_PENDING" ? "PROVIDER_GATEWAY_TIMEOUT" : null;
      const finished = status === "PENDING" ? created : created + 90_000;
      const tx = await client.query(
        `INSERT INTO transactions (idempotency_key, user_id, package_id, target_phone, amount, cost_amount, tax_type, status, provider_ref, error_message, created_at, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::timestamptz,$12::timestamptz) RETURNING id`,
        [key, userId, pkg.id, phone, fmt(price), fmt(cost), taxType, status, ref, err, iso(created), iso(finished)]
      );
      const txId = tx.rows[0].id as string;
      bal -= price;
      await client.query(
        `INSERT INTO wallet_ledger (wallet_id, transaction_id, entry_type, amount, balance_after, created_at)
         VALUES ($1,$2,'DEBIT',$3,$4,$5::timestamptz)`,
        [walletId, txId, fmt(price), fmt(bal), iso(created)]
      );
      const ev = (st: string, note: string | null, at2: number) =>
        client.query(
          `INSERT INTO transaction_events (transaction_id, status, note, created_at) VALUES ($1,$2,$3,$4::timestamptz)`,
          [txId, st, note, iso(at2)]
        );
      await ev("PENDING", "Talep alındı, bakiye düşüldü", created);
      if (status === "SUCCESS") await ev("SUCCESS", `Sağlayıcı onayı: ${ref}`, finished);
      if (status === "UNKNOWN_PENDING") await ev("UNKNOWN_PENDING", err, finished);
      if (status === "FAILED") {
        await ev("FAILED", `Sağlayıcı reddetti, iade edildi: ${err}`, finished);
        bal += price;
        await client.query(
          `INSERT INTO wallet_ledger (wallet_id, transaction_id, entry_type, amount, balance_after, created_at)
           VALUES ($1,$2,'REFUND',$3,$4,$5::timestamptz)`,
          [walletId, txId, fmt(price), fmt(bal), iso(finished)]
        );
      }
    }
    await client.query(`UPDATE wallets SET balance = $1::numeric, updated_at = NOW() WHERE id = $2`, [fmt(bal), walletId]);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    // Eşzamanlı ikinci tohumlama: aynı sabit anahtarlar (seed-initial-deposit, seed-tx-NNN) UNIQUE ihlali verir.
    // Diğer taraf zaten tohumladı; sessizce yok say (başka hata türleri fırlatılır).
    if ((e as { code?: string }).code === "23505") return;
    throw e;
  } finally {
    client.release();
  }
}
