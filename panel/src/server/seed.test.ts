// Seed tutarlılık testi: npm run test:seed (bellek içi PGlite, .env okunmaz).
import "./env";
import assert from "node:assert/strict";
import { pool } from "@shared/db";
import { setup } from "@shared/setup";
import { depositToWallet, getAccountingReport } from "@shared/features";
import { DEALER_EMAIL, seedPanelData } from "./seed";

async function main() {
  await setup({ keepOpen: true });
  await seedPanelData();
  await seedPanelData(); // ikinci çağrı yeni satır eklememeli
  const dealer = (await pool.query(`SELECT id FROM users WHERE email = $1`, [DEALER_EMAIL])).rows[0].id as string;

  // 1) Her cüzdan: ledger zinciri tutarlı, son satır = bakiye, toplam = bakiye
  const wallets = await pool.query(`SELECT id, user_id, balance::text AS balance FROM wallets`);
  assert.ok(wallets.rows.length >= 1);
  for (const w of wallets.rows) {
    const led = (
      await pool.query(
        `SELECT entry_type, amount::numeric::text AS amount, balance_after::text AS after, created_at
         FROM wallet_ledger WHERE wallet_id = $1 ORDER BY created_at ASC, id ASC`,
        [w.id]
      )
    ).rows;
    let prev = 0;
    let lastTs = 0;
    for (const [i, e] of led.entries()) {
      const delta = Math.round(Number(e.amount) * 100) * (e.entry_type === "DEBIT" ? -1 : 1);
      prev += delta;
      assert.equal((prev / 100).toFixed(2), Number(e.after).toFixed(2), `zincir kırık: cüzdan ${w.id} satır ${i}`);
      const ts = new Date(e.created_at).getTime();
      if (w.user_id === dealer) assert.ok(ts > lastTs, `ledger zamanları kesin artan değil (satır ${i})`);
      lastTs = ts;
    }
    assert.equal((prev / 100).toFixed(2), Number(w.balance).toFixed(2), 'son satır bakiyeye eşit değil');
    const sum = await pool.query(
      `SELECT COALESCE(SUM(CASE WHEN entry_type = 'DEBIT' THEN -amount ELSE amount END), 0)::text AS s FROM wallet_ledger WHERE wallet_id = $1`,
      [w.id]
    );
    assert.equal(Number(sum.rows[0].s).toFixed(2), Number(w.balance).toFixed(2), 'ledger toplamı bakiyeye eşit değil');
  }
  console.log("[GEÇTİ] ledger zinciri kronolojik ve tutarlı; son satır = bakiye; toplam = bakiye");

  // 2) İşlemler + olaylar
  const txs = (await pool.query(`SELECT id, status FROM transactions WHERE user_id = $1`, [dealer])).rows;
  assert.equal(txs.length, 25);
  for (const t of txs) {
    const ev = (await pool.query(`SELECT status FROM transaction_events WHERE transaction_id = $1 ORDER BY created_at, id`, [t.id])).rows;
    assert.equal(ev[0]?.status, "PENDING");
    assert.equal(ev.at(-1)?.status, t.status, "son olay durumu işlem durumuna eşit değil");
    if (t.status === "FAILED") {
      const r = await pool.query(`SELECT 1 FROM wallet_ledger WHERE transaction_id = $1 AND entry_type = 'REFUND'`, [t.id]);
      assert.equal(r.rowCount, 1, "FAILED işlemin iade kaydı yok");
    }
  }
  console.log("[GEÇTİ] 25 işlem, olay geçmişi durumla uyumlu, FAILED işlemlerde iade var");

  // 3) Paket kategorileri
  const cat = await pool.query(`SELECT category, COUNT(*)::int AS c FROM packages GROUP BY category`);
  const by = Object.fromEntries(cat.rows.map((r) => [String(r.category), r.c as number]));
  for (const k of ["VOICE", "SMS", "DATA", "MIXED", "TOPUP", "EPIN"]) assert.ok(by[k] > 0, `kategori yok: ${k}`);
  assert.equal(by["null"] ?? 0, 0, "kategorisiz paket var");
  assert.equal((await pool.query(`SELECT 1 FROM packages WHERE external_package_id = 'TCELL_80TL'`)).rowCount, 1);
  console.log("[GEÇTİ] paket kategorileri dolu, TCELL_80TL duruyor");

  // 4) Tohumlanan banka referansı tekrar kredi vermez
  await assert.rejects(() => depositToWallet(dealer, "1.00", "seed-test-key-1", "havale-seed-0001"), /DUPLICATE_BANK_REFERENCE/);
  console.log("[GEÇTİ] tohum banka referansı ikinci kez kabul edilmedi");

  // 5) Vergi türleri ve SMMM muhasebe raporu tutarlılığı
  const taxRows = (await pool.query(`SELECT country_code, category, tax_type FROM packages`)).rows;
  for (const r of taxRows) {
    const expected = r.category === "EPIN" ? "KDV_20" : r.country_code === "TR" ? "OZEL_MATRAH" : "YURTDISI";
    assert.equal(r.tax_type, expected, `beklenmeyen tax_type: ${r.country_code}/${r.category}=${r.tax_type}`);
  }
  const okCount = (await pool.query(`SELECT COUNT(*)::int AS c FROM transactions WHERE status = 'SUCCESS'`)).rows[0].c as number;
  const rep = await getAccountingReport({ includeRows: true });
  assert.equal(rep.totals.txCount, okCount, "muhasebe txCount != SUCCESS sayısı");
  assert.equal(rep.salesRows?.length, okCount, "muhasebe salesRows sayısı != SUCCESS sayısı");
  assert.ok(rep.totals.depositCount >= 1 && rep.deposits.some((d) => d.bank_reference === "HAVALE-SEED-0001"), "HAVALE-SEED-0001 raporda yok");
  const gross = Math.round(Number(rep.totals.grossSales) * 100);
  const cost = Math.round(Number(rep.totals.totalCost) * 100);
  const margin = Math.round(Number(rep.totals.grossMargin) * 100);
  assert.equal(gross - cost, margin, "brüt kâr = satış - maliyet tutmadı");
  console.log("[GEÇTİ] paket vergi türleri dolu ve SMMM muhasebe raporu tutarlı");
  process.exit(0);
}

main().catch((e) => {
  console.error("SEED TESTİ BAŞARISIZ:", e);
  process.exit(1);
});
