import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { pool } from './db';
import { executeTopup } from './topupService';

async function getTestContext() {
  const user = (await pool.query(`SELECT id FROM users WHERE email = 'test-bayi@panel.local'`)).rows[0];
  const pkg = (await pool.query(`SELECT id FROM packages WHERE external_package_id = 'TCELL_80TL'`)).rows[0];
  return { userId: user.id as string, packageId: pkg.id as string };
}

async function resetBalance(userId: string, amount = '100.00') {
  // Bakiye ayarı ledger'a düzeltme kaydı (CREDIT/DEBIT, transaction_id yok) olarak yazılır.
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const w = await c.query(`SELECT id, balance FROM wallets WHERE user_id = $1 FOR UPDATE`, [userId]);
    const diff = await c.query(`SELECT ($1::numeric - $2::numeric) AS d`, [amount, w.rows[0].balance]);
    const d = diff.rows[0].d as string;
    if (Number(d) !== 0) {
      await c.query(`UPDATE wallets SET balance = $1::numeric WHERE id = $2`, [amount, w.rows[0].id]);
      await c.query(
        `INSERT INTO wallet_ledger (wallet_id, entry_type, amount, balance_after)
         VALUES ($1, $2, abs($3::numeric), $4::numeric)`,
        [w.rows[0].id, Number(d) > 0 ? 'CREDIT' : 'DEBIT', d, amount]
      );
    }
    await c.query('COMMIT');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    c.release();
  }
}

async function getBalance(userId: string) {
  const res = await pool.query(`SELECT balance FROM wallets WHERE user_id = $1`, [userId]);
  return res.rows[0].balance as string;
}

export async function runValidationSuite() {
  const { userId, packageId } = await getTestContext();
  console.log('--- NEON GEÇERLİLİK TESTLERİ BAŞLIYOR ---\n');

  // TEST 1: Neon Pool, FOR UPDATE Kilidi ve Başarılı Yükleme
  await resetBalance(userId, '100.00');
  const t1 = await executeTopup({
    userId,
    packageId,
    targetPhone: '05321112233',
    idempotencyKey: `t1-${crypto.randomUUID()}`,
    simulationMode: 'SUCCESS',
  });
  assert.equal(t1.transaction.status, 'SUCCESS');
  assert.equal(await getBalance(userId), '20.00');
  console.log('[GEÇTİ] Test 1: Neon Pool + FOR UPDATE + Başarılı Yükleme (100.00 -> 20.00 TRY)');

  // TEST 2: Eşzamanlılık (Race Condition) - Aynı milisaniyede 2 adet 80 TL'lik istek
  await resetBalance(userId, '100.00');
  const results = await Promise.allSettled([
    executeTopup({
      userId,
      packageId,
      targetPhone: '05321112233',
      idempotencyKey: `t2a-${crypto.randomUUID()}`,
      simulationMode: 'SUCCESS',
    }),
    executeTopup({
      userId,
      packageId,
      targetPhone: '05321112244',
      idempotencyKey: `t2b-${crypto.randomUUID()}`,
      simulationMode: 'SUCCESS',
    }),
  ]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);
  const rejectedReason = (rejected[0] as PromiseRejectedResult).reason;
  assert.ok(rejectedReason instanceof Error);
  assert.equal(rejectedReason.message, 'INSUFFICIENT_BALANCE');
  assert.equal(await getBalance(userId), '20.00');
  console.log('[GEÇTİ] Test 2: Eşzamanlılık (Race Condition) engellendi, bakiye eksiye düşmedi (20.00 TRY)');

  // TEST 3: Idempotency (Çift Tıklama) - Aynı anahtarla 2 istek
  await resetBalance(userId, '100.00');
  const sameKey = `t3-${crypto.randomUUID()}`;
  const firstCall = await executeTopup({
    userId,
    packageId,
    targetPhone: '05321112233',
    idempotencyKey: sameKey,
    simulationMode: 'SUCCESS',
  });
  const secondCall = await executeTopup({
    userId,
    packageId,
    targetPhone: '05321112233',
    idempotencyKey: sameKey,
    simulationMode: 'SUCCESS',
  });
  assert.equal(firstCall.duplicate, false);
  assert.equal(secondCall.duplicate, true);
  assert.equal(firstCall.transaction.id, secondCall.transaction.id);
  assert.equal(await getBalance(userId), '20.00');
  console.log('[GEÇTİ] Test 3: Idempotency (Çift Tıklama) yakalandı, bakiye tek sefer düştü');

  // TEST 4: Sağlayıcı Kesin Hatası ve Otomatik İade (Refund)
  await resetBalance(userId, '100.00');
  const t4 = await executeTopup({
    userId,
    packageId,
    targetPhone: '05000000000',
    idempotencyKey: `t4-${crypto.randomUUID()}`,
    simulationMode: 'FORCE_FAIL',
  });
  assert.equal(t4.transaction.status, 'FAILED');
  assert.equal(await getBalance(userId), '100.00');
  const ledgerCheck = await pool.query(
    `SELECT entry_type FROM wallet_ledger WHERE transaction_id = $1 ORDER BY created_at ASC`,
    [t4.transaction.id]
  );
  assert.deepEqual(
    ledgerCheck.rows.map((r) => r.entry_type),
    ['DEBIT', 'REFUND']
  );
  console.log('[GEÇTİ] Test 4: Sağlayıcı hatasında bakiye otomatik iade edildi (DEBIT + REFUND)');

  // TEST 5: Timeout / Ağ Kopması (Bakiye İade Edilmeden Beklemeye Alınır)
  await resetBalance(userId, '100.00');
  const t5 = await executeTopup({
    userId,
    packageId,
    targetPhone: '05329998877',
    idempotencyKey: `t5-${crypto.randomUUID()}`,
    simulationMode: 'FORCE_TIMEOUT',
  });
  assert.equal(t5.transaction.status, 'UNKNOWN_PENDING');
  assert.equal(await getBalance(userId), '20.00');
  console.log('[GEÇTİ] Test 5: Timeout durumunda işlem UNKNOWN_PENDING oldu, hatalı iade engellendi');

  console.log('\nTÜM 5 GEÇERLİLİK TESTİ BAŞARIYLA TAMAMLANDI.');
  await pool.end();
}

if (require.main === module) {
  runValidationSuite().catch(async (err) => {
    console.error('\nTEST BAŞARISIZ:', err);
    await pool.end();
    process.exit(1);
  });
}
