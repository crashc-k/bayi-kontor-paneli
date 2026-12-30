import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { pool } from './db';
import { executeTopup } from './topupService';
import { reconcileStuckTransactions, refundTransaction, markTransactionSuccess } from './recovery';
import { depositToWallet, getTransactionHistory, getTransactionDetail, getWalletStatement, getDashboardSummary,
  createDepositRequest, approveDepositRequest, rejectDepositRequest, listDepositRequests, getDepositReceipt, getAccountingReport } from './features';
import { queryReloadlyStatusByCustomId } from './providers/reloadly';
import { queryConfiguredProviderStatus } from './providers/index';

// Her çalıştırma kendi taze bayisini kullanır: bakiye == ledger toplamı doğrulanabilir.
async function createDealer() {
  const email = `recover-${crypto.randomUUID()}@panel.local`;
  const u = await pool.query(
    `INSERT INTO users (email, full_name, role) VALUES ($1, 'Recover Test', 'DEALER') RETURNING id`,
    [email]
  );
  const userId = u.rows[0].id as string;
  await pool.query(`INSERT INTO wallets (user_id, currency, balance) VALUES ($1, 'TRY', 0)`, [userId]);
  await depositToWallet(userId, '1000.00', `seed-${crypto.randomUUID()}`);
  return userId;
}

async function getPackageId() {
  return (await pool.query(`SELECT id FROM packages WHERE external_package_id = 'TCELL_80TL'`)).rows[0].id as string;
}

async function getBalance(userId: string) {
  return (await pool.query(`SELECT balance::text AS b FROM wallets WHERE user_id = $1`, [userId])).rows[0].b as string;
}

async function getTx(id: string) {
  return (await pool.query(`SELECT * FROM transactions WHERE id = $1`, [id])).rows[0];
}

async function ledgerCount(txId: string, type: string) {
  const r = await pool.query(
    `SELECT COUNT(*)::int AS c FROM wallet_ledger WHERE transaction_id = $1 AND entry_type = $2`,
    [txId, type]
  );
  return r.rows[0].c as number;
}

async function assertLedgerConsistent(userId: string) {
  const r = await pool.query(
    `SELECT w.balance::text AS balance,
            COALESCE(SUM(CASE WHEN l.entry_type IN ('CREDIT','REFUND') THEN l.amount
                              WHEN l.entry_type = 'DEBIT' THEN -l.amount END), 0)::text AS ledger_sum
     FROM wallets w LEFT JOIN wallet_ledger l ON l.wallet_id = w.id
     WHERE w.user_id = $1 GROUP BY w.balance`,
    [userId]
  );
  assert.equal(r.rows[0].balance, r.rows[0].ledger_sum, 'bakiye ile ledger toplamı tutmuyor');
}

// Faz 1 sonrası çökmeyi taklit eder: bakiye düşmüş, DEBIT yazılmış, işlem takılı kalmış.
async function seedStuck(userId: string, packageId: string, status: 'PENDING' | 'UNKNOWN_PENDING', ageMinutes: number) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const w = await c.query(`SELECT id FROM wallets WHERE user_id = $1 FOR UPDATE`, [userId]);
    const walletId = w.rows[0].id as string;
    const upd = await c.query(
      `UPDATE wallets SET balance = balance - 80.00 WHERE id = $1 RETURNING balance`,
      [walletId]
    );
    const tx = await c.query(
      `INSERT INTO transactions (idempotency_key, user_id, package_id, target_phone, amount, status, created_at, updated_at)
       VALUES ($1, $2, $3, '05320000000', 80.00, $4, NOW() - ($5::float8 * INTERVAL '1 minute'), NOW() - ($5::float8 * INTERVAL '1 minute')) RETURNING id`,
      [`seed-${crypto.randomUUID()}`, userId, packageId, status, ageMinutes]
    );
    await c.query(
      `INSERT INTO wallet_ledger (wallet_id, transaction_id, entry_type, amount, balance_after)
       VALUES ($1, $2, 'DEBIT', 80.00, $3)`,
      [walletId, tx.rows[0].id, upd.rows[0].balance]
    );
    await c.query('COMMIT');
    return tx.rows[0].id as string;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

export async function run() {
  const packageId = await getPackageId();
  console.log('--- RECOVERY / FEATURES TESTLERİ BAŞLIYOR ---\n');

  // R1: bekleyen PENDING -> sağlayıcı SUCCESS
  {
    const userId = await createDealer();
    const txId = await seedStuck(userId, packageId, 'PENDING', 10);
    assert.equal(await getBalance(userId), '920.00');
    const rep = await reconcileStuckTransactions({ userId, providerMode: 'SUCCESS' });
    assert.equal(rep.succeeded, 1);
    const tx = await getTx(txId);
    assert.equal(tx.status, 'SUCCESS');
    assert.ok(tx.provider_ref);
    assert.equal(await getBalance(userId), '920.00'); // iade yok
    assert.equal(await ledgerCount(txId, 'REFUND'), 0);
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R1: PENDING + sağlayıcı SUCCESS -> SUCCESS, bakiye değişmedi');
  }

  // R2: bekleyen PENDING -> sağlayıcı FAILED -> tek iade
  {
    const userId = await createDealer();
    const txId = await seedStuck(userId, packageId, 'PENDING', 10);
    const rep = await reconcileStuckTransactions({ userId, providerMode: 'FAILED' });
    assert.equal(rep.refunded, 1);
    assert.equal((await getTx(txId)).status, 'FAILED');
    assert.equal(await getBalance(userId), '1000.00');
    assert.equal(await ledgerCount(txId, 'REFUND'), 1);
    // ikinci tur: artık aday yok, iade tekrarlanmaz
    const rep2 = await reconcileStuckTransactions({ userId, providerMode: 'FAILED' });
    assert.equal(rep2.scanned, 0);
    assert.equal(await getBalance(userId), '1000.00');
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R2: PENDING + sağlayıcı FAILED -> tek iade, tekrar turda çift iade yok');
  }

  // R3: taze PENDING (5 dk dolmamış) dokunulmaz
  {
    const userId = await createDealer();
    const txId = await seedStuck(userId, packageId, 'PENDING', 0);
    const rep = await reconcileStuckTransactions({ userId, providerMode: 'FAILED' });
    assert.equal(rep.scanned, 0);
    assert.equal((await getTx(txId)).status, 'PENDING');
    assert.equal(await getBalance(userId), '920.00');
    console.log('[GEÇTİ] R3: süresi dolmamış PENDING toparlanmadı');
  }

  // R4: UNKNOWN_PENDING + UNKNOWN -> dokunma, sayaç artar; sonra SUCCESS ile çözülür
  {
    const userId = await createDealer();
    const txId = await seedStuck(userId, packageId, 'UNKNOWN_PENDING', 0);
    const rep = await reconcileStuckTransactions({ userId, providerMode: 'UNKNOWN' });
    assert.equal(rep.stillUnknown, 1);
    let tx = await getTx(txId);
    assert.equal(tx.status, 'UNKNOWN_PENDING');
    assert.equal(tx.reconcile_attempts, 1);
    assert.ok(tx.last_checked_at);
    assert.equal(await getBalance(userId), '920.00');
    // sağlayıcı sorgusu istisna fırlatırsa da iade edilmez
    const repEx = await reconcileStuckTransactions({
      userId,
      statusQuery: async () => {
        throw new Error('NETWORK_DOWN');
      },
    });
    assert.equal(repEx.stillUnknown, 1);
    assert.match(repEx.items[0].note ?? '', /PROVIDER_QUERY_EXCEPTION: NETWORK_DOWN/);
    assert.equal(await getBalance(userId), '920.00');
    const rep2 = await reconcileStuckTransactions({ userId, providerMode: 'SUCCESS' });
    assert.equal(rep2.succeeded, 1);
    tx = await getTx(txId);
    assert.equal(tx.status, 'SUCCESS');
    assert.equal(tx.reconcile_attempts, 3);
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R4: UNKNOWN_PENDING bekletildi (sayaç arttı, iade yok), sonra çözüldü');
  }

  // R5: iki eşzamanlı reconcile -> tek iade
  {
    const userId = await createDealer();
    const txId = await seedStuck(userId, packageId, 'PENDING', 10);
    const reps = await Promise.all([
      reconcileStuckTransactions({ userId, providerMode: 'FAILED' }),
      reconcileStuckTransactions({ userId, providerMode: 'FAILED' }),
    ]);
    assert.equal(reps[0].refunded + reps[1].refunded, 1);
    assert.equal(reps[0].errors + reps[1].errors, 0);
    assert.equal(await ledgerCount(txId, 'REFUND'), 1);
    assert.equal(await getBalance(userId), '1000.00');
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R5: iki eşzamanlı reconcile tek iade üretti');
  }

  // R6: manuel yönetici fonksiyonları
  {
    const userId = await createDealer();
    const a = await seedStuck(userId, packageId, 'UNKNOWN_PENDING', 0);
    const r1 = await refundTransaction(a, 'müşteri talebi');
    assert.equal(r1.changed, true);
    const r2 = await refundTransaction(a, 'tekrar');
    assert.equal(r2.changed, false);
    assert.equal(await ledgerCount(a, 'REFUND'), 1);
    assert.equal(await getBalance(userId), '1000.00');
    await assert.rejects(() => markTransactionSuccess(a, 'REF-X'), /TRANSACTION_ALREADY_REFUNDED/);

    const b = await seedStuck(userId, packageId, 'PENDING', 0);
    const m1 = await markTransactionSuccess(b, 'REF-MANUAL-1');
    assert.equal(m1.changed, true);
    assert.equal((await markTransactionSuccess(b, 'REF-MANUAL-1')).changed, false);
    await assert.rejects(() => refundTransaction(b, 'geç'), /TRANSACTION_NOT_REFUNDABLE/);
    assert.equal(await getBalance(userId), '920.00');
    await assert.rejects(() => refundTransaction(crypto.randomUUID(), 'x'), /TRANSACTION_NOT_FOUND/);
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R6: manuel iade/başarı idempotent, çelişkili geçişler reddedildi');
  }

  // R7: sağlayıcı çağrısı istisna -> UNKNOWN_PENDING, iade yok
  {
    const userId = await createDealer();
    const t = await executeTopup({
      userId,
      packageId,
      targetPhone: '05321110000',
      idempotencyKey: `ex-${crypto.randomUUID()}`,
      simulationMode: 'FORCE_EXCEPTION',
    });
    assert.equal(t.transaction.status, 'UNKNOWN_PENDING');
    assert.equal(await getBalance(userId), '920.00');
    assert.equal(await ledgerCount(t.transaction.id, 'REFUND'), 0);
    const rep = await reconcileStuckTransactions({ userId, providerMode: 'FAILED' });
    assert.equal(rep.refunded, 1);
    assert.equal(await getBalance(userId), '1000.00');
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R7: ağ istisnasında UNKNOWN_PENDING, recovery sonradan iade etti');
  }

  // R8: deposit idempotent
  {
    const userId = await createDealer();
    const key = `dep-${crypto.randomUUID()}`;
    const d1 = await depositToWallet(userId, '50.25', key);
    const [d2, d3] = await Promise.all([depositToWallet(userId, '50.25', key), depositToWallet(userId, '50.25', key)]);
    assert.equal(d1.duplicate, false);
    assert.equal(d2.duplicate, true);
    assert.equal(d3.duplicate, true);
    assert.equal(await getBalance(userId), '1050.25');
    await assert.rejects(() => depositToWallet(userId, '10.00', key), /IDEMPOTENCY_KEY_REUSED/);
    await assert.rejects(() => depositToWallet(userId, '-5', `k-${crypto.randomUUID()}`), /INVALID_AMOUNT/);
    await assert.rejects(() => depositToWallet(userId, '1e3', `k-${crypto.randomUUID()}`), /INVALID_AMOUNT/);
    await assert.rejects(() => depositToWallet(userId, '1.234', `k-${crypto.randomUUID()}`), /INVALID_AMOUNT/);
    assert.equal(await getBalance(userId), '1050.25');
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R8: deposit idempotent (eşzamanlı dahil), geçersiz tutarlar reddedildi');
  }

  // R10: min süre alt sınırı, idempotency çakışmaları
  {
    await assert.rejects(() => reconcileStuckTransactions({ pendingOlderThanMinutes: 1 }), /INVALID_PENDING_OLDER_THAN_MINUTES/);
    const u1 = await createDealer();
    const u2 = await createDealer();
    const key = `idem-${crypto.randomUUID()}`;
    await executeTopup({ userId: u1, packageId, targetPhone: '05321234567', idempotencyKey: key, simulationMode: 'SUCCESS' });
    await assert.rejects(
      () => executeTopup({ userId: u1, packageId, targetPhone: '05329999999', idempotencyKey: key }),
      /IDEMPOTENCY_KEY_REUSE/
    );
    await assert.rejects(
      () => executeTopup({ userId: u2, packageId, targetPhone: '05321234567', idempotencyKey: key }),
      /IDEMPOTENCY_KEY_CONFLICT/
    );
    assert.equal(await getBalance(u2), '1000.00');
    // Eşzamanlı, farklı bayiler, aynı yeni anahtar: biri başarılı, diğeri temiz hata
    const k2 = `idem-${crypto.randomUUID()}`;
    const rs = await Promise.allSettled([
      executeTopup({ userId: u1, packageId, targetPhone: '05320000001', idempotencyKey: k2, simulationMode: 'SUCCESS' }),
      executeTopup({ userId: u2, packageId, targetPhone: '05320000001', idempotencyKey: k2, simulationMode: 'SUCCESS' }),
    ]);
    assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
    const bad = rs.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    assert.match(String(bad.reason?.message), /IDEMPOTENCY_KEY_CONFLICT/);
    await assertLedgerConsistent(u1);
    await assertLedgerConsistent(u2);
    console.log('[GEÇTİ] R10: min süre alt sınırı, IDEMPOTENCY_KEY_REUSE/CONFLICT temiz hata');
  }

  // R11: Faz 3 durum koruması (recovery bitirdikten sonra executeTopup sonuçlandırması no-op)
  {
    const userId = await createDealer();
    for (const mode of ['FORCE_FAIL', 'SUCCESS'] as const) {
      const before = await getBalance(userId);
      const t = await executeTopup({
        userId,
        packageId,
        targetPhone: '05327770000',
        idempotencyKey: `p3-${crypto.randomUUID()}`,
        simulationMode: mode,
        testHookBeforeFinalize: async (txId) => {
          await pool.query(
            `UPDATE transactions SET created_at = NOW() - INTERVAL '10 minutes' WHERE id = $1`,
            [txId]
          );
          const rep = await reconcileStuckTransactions({ userId, providerMode: 'FAILED' });
          assert.equal(rep.refunded, 1);
        },
      });
      assert.equal(t.transaction.status, 'FAILED'); // recovery sonucu korunur
      assert.equal(await ledgerCount(t.transaction.id, 'REFUND'), 1); // çift iade yok
      assert.equal((await getTx(t.transaction.id)).status, 'FAILED');
      assert.equal(await getBalance(userId), before);
    }
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R11: Faz 3 sonuçlandırması recovery sonrası no-op (çift iade / FAILED->SUCCESS yok)');
  }

  // R12: manuel iade ile reconcile yarışı
  {
    const userId = await createDealer();
    const txId = await seedStuck(userId, packageId, 'PENDING', 10);
    const [m, rep] = await Promise.all([
      refundTransaction(txId, 'yarış testi'),
      reconcileStuckTransactions({ userId, providerMode: 'FAILED' }),
    ]);
    assert.equal(rep.errors, 0);
    assert.equal((m.changed ? 1 : 0) + rep.refunded, 1);
    assert.equal(await ledgerCount(txId, 'REFUND'), 1);
    assert.equal(await getBalance(userId), '1000.00');
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R12: manuel iade + reconcile yarışı tek iade üretti');
  }

  // R9: geçmiş / ekstre / pano
  {
    const userId = await createDealer();
    await executeTopup({ userId, packageId, targetPhone: '05329990001', idempotencyKey: `h1-${crypto.randomUUID()}`, simulationMode: 'SUCCESS' });
    await executeTopup({ userId, packageId, targetPhone: '05329990002', idempotencyKey: `h2-${crypto.randomUUID()}`, simulationMode: 'FORCE_FAIL' });
    await executeTopup({ userId, packageId, targetPhone: '05329990003', idempotencyKey: `h3-${crypto.randomUUID()}`, simulationMode: 'FORCE_TIMEOUT' });

    const all = await getTransactionHistory({ userId });
    assert.equal(all.rows.length, 3);
    const ok = await getTransactionHistory({ userId, status: 'SUCCESS' });
    assert.equal(ok.rows.length, 1);
    assert.equal(ok.rows[0].amount, '80.00');
    const byPhone = await getTransactionHistory({ userId, phone: '0002' });
    assert.equal(byPhone.rows.length, 1);
    const inj = await getTransactionHistory({ userId, phone: "' OR '1'='1", status: "SUCCESS' OR 1=1 --" });
    assert.equal(inj.rows.length, 0);
    const wild = await getTransactionHistory({ userId, phone: '%' });
    assert.equal(wild.rows.length, 0); // joker kaçırıldı
    const paged = await getTransactionHistory({ userId, limit: 2, offset: 2 });
    assert.equal(paged.rows.length, 1);
    await assert.rejects(() => getTransactionHistory({ userId, limit: 1000 }), /INVALID_LIMIT/);
    await assert.rejects(() => getTransactionHistory({ userId, from: 'not-a-date' }), /INVALID_DATE/);

    const st = await getWalletStatement(userId, {});
    // CREDIT 1000, DEBIT x3, REFUND x1
    assert.equal(st.totals.credit, '1000.00');
    assert.equal(st.totals.debit, '240.00');
    assert.equal(st.totals.refund, '80.00');
    assert.equal(st.totals.total_entries, 5);
    const none = await getWalletStatement(userId, { from: new Date(Date.now() + 86_400_000) });
    assert.equal(none.entries.length, 0);

    const dash = await getDashboardSummary(userId);
    assert.equal(dash.balance, '840.00'); // 1000 - 80 (başarılı) - 80 (timeout bekliyor)
    assert.equal(dash.pendingCount, 1);
    assert.equal(dash.todayVolume, '80.00');
    assert.equal(dash.successRate, '50.00'); // 1 SUCCESS / (1 SUCCESS + 1 FAILED)
    assert.equal(dash.last7Days.length, 7);
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R9: geçmiş filtreleri, SQL injection denemesi, ekstre ve pano doğru');
  }

  // R13: aynı banka referansı farklı idempotency anahtarıyla çift kredi vermez
  {
    const userId = await createDealer();
    const ref = `HVL-${crypto.randomUUID().slice(0, 8)}`;
    const a = await depositToWallet(userId, '50.00', `bk-${crypto.randomUUID()}`, ref);
    assert.equal(a.duplicate, false);
    await assert.rejects(() => depositToWallet(userId, '50.00', `bk-${crypto.randomUUID()}`, ref.toLowerCase()), /DUPLICATE_BANK_REFERENCE/);
    const keyB = `bk-${crypto.randomUUID()}`;
    const [x, y] = await Promise.allSettled([
      depositToWallet(userId, '10.00', keyB, `${ref}-2`),
      depositToWallet(userId, '10.00', `bk-${crypto.randomUUID()}`, `${ref}-2`),
    ]);
    assert.equal([x, y].filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(await getBalance(userId), '1060.00'); // 1000 + 50 + 10
    // Aynı anahtar + aynı referans tekrarı hata değil, duplicate döner
    const again = await depositToWallet(userId, '50.00', 'bk-same-key-1', `${ref}-3`);
    const rep = await depositToWallet(userId, '50.00', 'bk-same-key-1', `${ref}-3`);
    assert.equal(again.duplicate, false);
    assert.equal(rep.duplicate, true);
    // Aynı anahtar FARKLI referansla: sessiz duplicate değil, açık hata
    await assert.rejects(() => depositToWallet(userId, '50.00', 'bk-same-key-1', `${ref}-OTHER`), /IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REFERENCE/);
    // Başka bayide aynı referans serbest
    const other = await createDealer();
    assert.equal((await depositToWallet(other, '5.00', `bk-${crypto.randomUUID()}`, ref)).duplicate, false);
    await assert.rejects(() => depositToWallet(userId, '5.00', `bk-${crypto.randomUUID()}`, 'ab'), /INVALID_BANK_REFERENCE/);
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R13: aynı banka referansı çift kredi vermedi (ardışık + eşzamanlı), başka bayide serbest');
  }

  // R14: durum geçmişi (transaction_events), operatör/çoklu durum/iade süzgeçleri, tek işlem
  {
    const userId = await createDealer();
    const k = () => `ev-${crypto.randomUUID()}`;
    const ok = await executeTopup({ userId, packageId, targetPhone: '05328880001', idempotencyKey: k(), simulationMode: 'SUCCESS' });
    const bad = await executeTopup({ userId, packageId, targetPhone: '05328880002', idempotencyKey: k(), simulationMode: 'FORCE_FAIL' });
    const to = await executeTopup({ userId, packageId, targetPhone: '05328880003', idempotencyKey: k(), simulationMode: 'FORCE_TIMEOUT' });
    const seq = async (id: string) => (await getTransactionDetail(userId, id)).events.map((e) => e.status).join('>');
    assert.equal(await seq(ok.transaction.id), 'PENDING>SUCCESS');
    assert.equal(await seq(bad.transaction.id), 'PENDING>FAILED');
    assert.equal(await seq(to.transaction.id), 'PENDING>UNKNOWN_PENDING');
    assert.equal((await getTransactionDetail(userId, ok.transaction.id)).eventsDerived, false);

    const multi = await getTransactionHistory({ userId, status: 'SUCCESS,UNKNOWN_PENDING' });
    assert.equal(multi.rows.length, 2);
    assert.equal((await getTransactionHistory({ userId, status: ['FAILED'] })).rows.length, 1);
    assert.equal((await getTransactionHistory({ userId, status: "SUCCESS' OR 1=1 --,FAILED", operator: "x' OR '1'='1" })).rows.length, 0);
    const op = await getTransactionHistory({ userId, operator: 'TURKCELL' });
    assert.equal(op.rows.length, 3);
    assert.equal(op.rows[0].operator, 'Turkcell');
    assert.equal(op.rows[0].country, 'TR');
    assert.equal((await getTransactionHistory({ userId, operator: 'Jazz' })).rows.length, 0);
    assert.equal((await getTransactionHistory({ userId, refunded: true })).rows.length, 1);
    assert.equal((await getTransactionHistory({ userId, refunded: false })).rows.length, 2);

    // Mutabakat durum geçişini olay olarak yazar; iade sonrası refunded=true
    await reconcileStuckTransactions({ userId, providerMode: 'UNKNOWN' });
    assert.equal(await seq(to.transaction.id), 'PENDING>UNKNOWN_PENDING>UNKNOWN_PENDING');
    await reconcileStuckTransactions({ userId, providerMode: 'FAILED' });
    assert.equal(await seq(to.transaction.id), 'PENDING>UNKNOWN_PENDING>UNKNOWN_PENDING>FAILED');
    const refunded = await getTransactionHistory({ userId, refunded: true });
    assert.equal(refunded.rows.length, 2);

    // Manuel iade de olay yazar
    const stuck = await seedStuck(userId, packageId, 'PENDING', 10);
    await refundTransaction(stuck, 'olay testi');
    const det = await getTransactionDetail(userId, stuck);
    assert.equal(det.events.at(-1)?.status, 'FAILED');
    assert.match(det.events.at(-1)?.note ?? '', /MANUAL_REFUND/);
    assert.equal(det.eventsDerived, false);

    // Başka bayinin işlemi görünmez
    const other = await createDealer();
    await assert.rejects(() => getTransactionDetail(other, ok.transaction.id), /TRANSACTION_NOT_FOUND/);
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R14: durum olayları, operatör/çoklu durum/iade süzgeçleri, tek işlem ve bayi izolasyonu doğru');
  }

  // R15: havale bildirimi = talep; bakiyeye dokunmaz, yalnız onayda tek kez kredi
  {
    const userId = await createDealer();
    const ref = `BNK-${crypto.randomUUID().slice(0, 8)}`;
    const key = `rq-${crypto.randomUUID()}`;
    const a = await createDepositRequest(userId, '200.00', ref, key);
    assert.equal(a.duplicate, false);
    assert.equal(a.request.status, 'PENDING');
    assert.equal(await getBalance(userId), '1000.00'); // talep bakiyeye dokunmadı
    const again = await createDepositRequest(userId, '200.00', ref.toLowerCase(), key);
    assert.equal(again.duplicate, true);
    assert.equal(again.request.id, a.request.id);
    await assert.rejects(() => createDepositRequest(userId, '201.00', ref, key), /IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_AMOUNT/);
    await assert.rejects(() => createDepositRequest(userId, '200.00', `${ref}X`, key), /IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REFERENCE/);
    await assert.rejects(() => createDepositRequest(userId, '200.00', ref, `rq-${crypto.randomUUID()}`), /DUPLICATE_BANK_REFERENCE/);
    await assert.rejects(() => createDepositRequest(userId, '0', `${ref}Z`, `rq-${crypto.randomUUID()}`), /INVALID_AMOUNT/);
    assert.equal((await listDepositRequests({ userId, status: 'PENDING' })).length, 1);

    // Onay: kredi tek kez; ikinci ve eşzamanlı onaylar reddedilir
    const ok = await approveDepositRequest(a.request.id, 'dekont görüldü');
    assert.equal(ok.request.status, 'APPROVED');
    assert.equal(await getBalance(userId), '1200.00');
    await assert.rejects(() => approveDepositRequest(a.request.id), /DEPOSIT_REQUEST_NOT_PENDING:APPROVED/);
    await assert.rejects(() => rejectDepositRequest(a.request.id), /DEPOSIT_REQUEST_NOT_PENDING:APPROVED/);
    assert.equal(await getBalance(userId), '1200.00');
    // Onaylı referans tekrar kullanılamaz
    await assert.rejects(() => createDepositRequest(userId, '5.00', ref, `rq-${crypto.randomUUID()}`), /DUPLICATE_BANK_REFERENCE/);

    // Eşzamanlı çift onay: tek kredi
    const b = await createDepositRequest(userId, '30.00', `${ref}-B`, `rq-${crypto.randomUUID()}`);
    const res = await Promise.allSettled([approveDepositRequest(b.request.id), approveDepositRequest(b.request.id)]);
    assert.equal(res.filter((r) => r.status === 'fulfilled').length, 1);
    assert.equal(await getBalance(userId), '1230.00');

    // Red: bakiye değişmez; reddedilen referans yeni talepte kullanılabilir; sonra onaylanamaz
    const c = await createDepositRequest(userId, '70.00', `${ref}-C`, `rq-${crypto.randomUUID()}`);
    const rj = await rejectDepositRequest(c.request.id, 'tutar uyuşmadı');
    assert.equal(rj.request.status, 'REJECTED');
    await assert.rejects(() => approveDepositRequest(c.request.id), /DEPOSIT_REQUEST_NOT_PENDING:REJECTED/);
    assert.equal(await getBalance(userId), '1230.00');
    const c2 = await createDepositRequest(userId, '70.00', `${ref}-C`, `rq-${crypto.randomUUID()}`);
    assert.equal(c2.request.status, 'PENDING');
    await assert.rejects(() => approveDepositRequest('00000000-0000-4000-8000-000000000000'), /DEPOSIT_REQUEST_NOT_FOUND/);
    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R15: talep bakiyeye dokunmadı, onay tek kez kredi verdi (ardışık + eşzamanlı), red/çift onay engellendi');
  }

  // R16: SMMM muhasebe raporu + maliyet/vergi türü snapshot koruması
  {
    const userId = await createDealer();
    const pkPkgId = (await pool.query(`SELECT id FROM packages WHERE external_package_id = 'JAZZ_5GB'`)).rows[0].id as string;
    const digitalExt = `DIGITAL_TEST_UC_${crypto.randomUUID().slice(0, 8)}`;
    const digRes = await pool.query(
      `INSERT INTO packages (provider_code, country_code, operator_name, external_package_id, title, cost_price, sale_price, tax_type)
       VALUES ('ASIA_TELECOM', 'TR', 'PUBG', $1, 'PUBG 60 UC Test', 100.00, 120.00, 'KDV_20')
       RETURNING id`,
      [digitalExt]
    );
    const digPkgId = digRes.rows[0].id as string;

    const k = () => `acc-${crypto.randomUUID()}`;
    await executeTopup({ userId, packageId, targetPhone: '05327770001', idempotencyKey: k(), simulationMode: 'SUCCESS' }); // TR 80/76 OZEL_MATRAH
    await executeTopup({ userId, packageId: pkPkgId, targetPhone: '+923001112233', idempotencyKey: k(), simulationMode: 'SUCCESS' }); // PK 40/35 YURTDISI
    await executeTopup({ userId, packageId: digPkgId, targetPhone: '05327770002', idempotencyKey: k(), simulationMode: 'SUCCESS' }); // 120/100 KDV_20
    await executeTopup({ userId, packageId, targetPhone: '05327770003', idempotencyKey: k(), simulationMode: 'FORCE_FAIL' });
    await executeTopup({ userId, packageId, targetPhone: '05327770004', idempotencyKey: k(), simulationMode: 'FORCE_TIMEOUT' });
    const bankRef = `SMMM-REF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    await depositToWallet(userId, '250.00', k(), bankRef);

    // Paket maliyeti sonradan değişse bile eski işlem snapshot maliyeti korunmalı
    await pool.query(`UPDATE packages SET cost_price = 50.00 WHERE id = $1`, [digPkgId]);

    const rep = await getAccountingReport({ userId, includeRows: true });
    const by = Object.fromEntries(rep.byTaxType.map((b) => [b.taxType, b]));

    assert.equal(by.OZEL_MATRAH.txCount, 1);
    assert.equal(by.OZEL_MATRAH.grossSales, '80.00');
    assert.equal(by.OZEL_MATRAH.totalCost, '76.00');
    assert.equal(by.OZEL_MATRAH.grossMargin, '4.00');
    assert.equal(by.OZEL_MATRAH.estimatedVat, '0.00');

    assert.equal(by.YURTDISI.txCount, 1);
    assert.equal(by.YURTDISI.grossSales, '40.00');
    assert.equal(by.YURTDISI.totalCost, '35.00');
    assert.equal(by.YURTDISI.grossMargin, '5.00');
    assert.equal(by.YURTDISI.estimatedVat, '0.00');

    assert.equal(by.KDV_20.txCount, 1);
    assert.equal(by.KDV_20.grossSales, '120.00');
    assert.equal(by.KDV_20.totalCost, '100.00'); // snapshot: 50.00 değil
    assert.equal(by.KDV_20.grossMargin, '20.00');
    assert.equal(by.KDV_20.estimatedVat, '20.00'); // 120 * 20 / 120

    assert.equal(rep.totals.txCount, 3);
    assert.equal(rep.totals.grossSales, '240.00');
    assert.equal(rep.totals.totalCost, '211.00');
    assert.equal(rep.totals.grossMargin, '29.00');
    assert.equal(rep.totals.estimatedVat, '20.00');
    assert.equal(rep.totals.refundedCount, 1);
    assert.equal(rep.totals.pendingCount, 1);
    assert.equal(rep.totals.depositCount, 1);
    assert.equal(rep.totals.depositTotal, '250.00');
    assert.equal(rep.deposits[0].bank_reference, bankRef);
    assert.equal(rep.salesRows?.length, 3);
    assert.equal(rep.salesRows?.find((r) => r.tax_type === 'KDV_20')?.cost_amount, '100.00');

    await assertLedgerConsistent(userId);
    console.log('[GEÇTİ] R16: SMMM muhasebe raporu, vergi kırılımları, havale listesi ve maliyet snapshot doğru');
  }

  // R17: dekont listede taşınmaz; tek talep için sahibine (ya da süzgeçsiz yöneticiye) verilir
  {
    const owner = await createDealer();
    const other = await createDealer();
    const data = 'data:image/png;base64,aGVsbG8=';
    const { request } = await createDepositRequest(owner, '10.00', `R17-${crypto.randomUUID()}`, `r17-${crypto.randomUUID()}`, data);
    const row = (await listDepositRequests({ userId: owner }))[0] as unknown as Record<string, unknown>;
    assert.equal(row.has_receipt, true);
    assert.equal('receipt_data' in row, false);
    assert.equal(await getDepositReceipt(request.id, owner), data);
    assert.equal(await getDepositReceipt(request.id), data);
    assert.equal(await getDepositReceipt(request.id, other), null);
    console.log('[GEÇTİ] R17: dekont listede yok, tek talep ucu sahibine sınırlı');
  }

  // R18: sağlayıcı raporundaki kaydın customIdentifier'ı eşit değilse sonuç uygulanmaz (ağ taklit edilir)
  {
    const realFetch = globalThis.fetch;
    const saved = { id: process.env.RELOADLY_CLIENT_ID, secret: process.env.RELOADLY_CLIENT_SECRET };
    process.env.RELOADLY_CLIENT_ID = 'test-id';
    process.env.RELOADLY_CLIENT_SECRET = 'test-secret';
    let content: unknown[] = [];
    globalThis.fetch = (async (url: unknown) =>
      new Response(JSON.stringify(String(url).includes('oauth') ? { access_token: 't', expires_in: 3600 } : { content }))) as typeof fetch;
    try {
      for (const status of ['SUCCESSFUL', 'FAILED', 'REFUNDED']) {
        content = [{ transactionId: 1, customIdentifier: 'baska-islem', status }];
        assert.equal((await queryReloadlyStatusByCustomId('benim-islem')).status, 'UNKNOWN', status);
        content = [{ transactionId: 1, status }];
        assert.equal((await queryReloadlyStatusByCustomId('benim-islem')).status, 'UNKNOWN', `${status} (kimliksiz)`);
      }
      content = [{ transactionId: 7, customIdentifier: 'benim-islem', status: 'SUCCESSFUL' }];
      assert.deepEqual(await queryReloadlyStatusByCustomId('benim-islem'), { status: 'SUCCESS', providerRef: 'RLD-7' });
    } finally {
      globalThis.fetch = realFetch;
      if (saved.id === undefined) delete process.env.RELOADLY_CLIENT_ID; else process.env.RELOADLY_CLIENT_ID = saved.id;
      if (saved.secret === undefined) delete process.env.RELOADLY_CLIENT_SECRET; else process.env.RELOADLY_CLIENT_SECRET = saved.secret;
    }
    console.log('[GEÇTİ] R18: eşleşmeyen customIdentifier UNKNOWN sayıldı');
  }

  // R19: genel HTTP sağlayıcı: yanıtın referenceId'si sorulan işlemle eşleşmiyorsa sonuç uygulanmaz
  {
    const realFetch = globalThis.fetch;
    const saved = { url: process.env.BEST_KONTOR_API_URL, key: process.env.BEST_KONTOR_API_KEY };
    process.env.BEST_KONTOR_API_URL = 'http://saglayici.invalid';
    process.env.BEST_KONTOR_API_KEY = 'test-key';
    let answer: Record<string, unknown> = {};
    globalThis.fetch = (async () => new Response(JSON.stringify(answer))) as typeof fetch;
    try {
      const userId = await createDealer();
      const txId = await seedStuck(userId, packageId, 'UNKNOWN_PENDING', 10);
      const reconcile = () =>
        reconcileStuckTransactions({ userId, statusQuery: (tx) => queryConfiguredProviderStatus('BEST_KONTOR', tx.id).then((r) => r!) });
      for (const status of ['SUCCESS', 'FAILED']) {
        for (const referenceId of ['baska-islem', undefined]) {
          answer = { status, providerRef: '1', referenceId };
          const rep = await reconcile();
          assert.equal(rep.stillUnknown, 1, `${status} ${referenceId}`);
          assert.equal((await getTx(txId)).status, 'UNKNOWN_PENDING');
          assert.equal(await getBalance(userId), '920.00');
          assert.equal(await ledgerCount(txId, 'REFUND'), 0);
        }
      }
      answer = { status: 'SUCCESS', providerRef: '7', referenceId: txId };
      assert.equal((await reconcile()).succeeded, 1);
      assert.equal((await getTx(txId)).provider_ref, 'BK-7');

      const failedId = await seedStuck(userId, packageId, 'UNKNOWN_PENDING', 10);
      answer = { status: 'FAILED', referenceId: failedId };
      assert.equal((await reconcile()).refunded, 1);
      assert.equal(await ledgerCount(failedId, 'REFUND'), 1);
      await assertLedgerConsistent(userId);
    } finally {
      globalThis.fetch = realFetch;
      if (saved.url === undefined) delete process.env.BEST_KONTOR_API_URL; else process.env.BEST_KONTOR_API_URL = saved.url;
      if (saved.key === undefined) delete process.env.BEST_KONTOR_API_KEY; else process.env.BEST_KONTOR_API_KEY = saved.key;
    }
    console.log('[GEÇTİ] R19: eşleşmeyen/eksik referenceId belirsiz sayıldı (iade ve başarı yok)');
  }

  console.log('\nTÜM RECOVERY / FEATURES TESTLERİ TAMAMLANDI.');
  await pool.end();
}

if (require.main === module) {
  run().catch(async (err) => {
    console.error('\nTEST BAŞARISIZ:', err);
    await pool.end();
    process.exit(1);
  });
}
