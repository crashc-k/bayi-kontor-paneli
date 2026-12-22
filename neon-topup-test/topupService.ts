import { pool } from './db';
import { dispatchProviderTopup, type ProviderCallResult } from './providers/index';

export type SimulationMode = 'SUCCESS' | 'FORCE_FAIL' | 'FORCE_TIMEOUT' | 'FORCE_EXCEPTION';

export interface TopupRequest {
  userId: string;
  packageId: string;
  targetPhone: string;
  idempotencyKey: string;
  simulationMode?: SimulationMode;
  // Yalnız test: Faz 2 ile Faz 3 arasında çalışır (yarış simülasyonu)
  testHookBeforeFinalize?: (transactionId: string) => Promise<void>;
}

// Harici API (Best Kontör / Asia Telecom) Simülasyonu
async function callExternalProvider(mode: SimulationMode): Promise<ProviderCallResult> {
  await new Promise((r) => setTimeout(r, 150)); // Ağ gecikmesi simülasyonu

  if (mode === 'FORCE_FAIL') {
    return { ok: false, timeout: false, error: 'INVALID_SUBSCRIBER_NUMBER' };
  }
  if (mode === 'FORCE_EXCEPTION') {
    // Ağ çökmesi simülasyonu: sağlayıcı çağrısı istisna fırlatır (sonuç bilinmiyor)
    throw new Error('NETWORK_CONNECTION_RESET');
  }
  if (mode === 'FORCE_TIMEOUT') {
    return { ok: false, timeout: true, error: 'PROVIDER_GATEWAY_TIMEOUT' };
  }
  return {
    ok: true,
    timeout: false,
    providerRef: `REF-${Math.floor(100000 + Math.random() * 900000)}`,
  };
}

export async function executeTopup(req: TopupRequest) {
  const mode = req.simulationMode ?? 'SUCCESS';

  // =========================================================================
  // FAZ 1: KISA DB TRANSACTION (Kilit Al -> Bakiye Düş -> PENDING Yaz -> Kilit Bırak)
  // =========================================================================
  let transactionId: string;
  let walletId: string;
  let amount: string;
  let providerCode = '';
  let countryCode = '';
  let externalPackageId = '';

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Bayinin cüzdanını satır bazında kilitle (Eşzamanlı istekleri sıraya dizer)
    const walletRes = await client.query(
      `SELECT id, balance FROM wallets WHERE user_id = $1 FOR UPDATE`,
      [req.userId]
    );
    if (walletRes.rowCount === 0) throw new Error('WALLET_NOT_FOUND');

    walletId = walletRes.rows[0].id;
    const currentBalance = Number(walletRes.rows[0].balance);

    // 2. Idempotency kontrolü (Aynı anahtarla daha önce işlem açılmış mı?)
    const existingTx = await client.query(
      `SELECT id, status, provider_ref, amount, user_id, package_id, target_phone
       FROM transactions WHERE idempotency_key = $1`,
      [req.idempotencyKey]
    );
    if (existingTx.rowCount && existingTx.rowCount > 0) {
      const prev = existingTx.rows[0];
      if (prev.user_id !== req.userId) throw new Error('IDEMPOTENCY_KEY_CONFLICT');
      if (prev.package_id !== req.packageId || prev.target_phone !== req.targetPhone) {
        throw new Error('IDEMPOTENCY_KEY_REUSE');
      }
      await client.query('COMMIT');
      return { duplicate: true, transaction: prev };
    }

    // 3. Paket fiyatını, maliyetini, vergi türünü ve sağlayıcı bilgisini çek (işlem anında dondurulur)
    const pkgRes = await client.query(
      `SELECT sale_price, cost_price, country_code, provider_code, external_package_id,
              COALESCE(tax_type, CASE WHEN country_code = 'TR' THEN 'OZEL_MATRAH' ELSE 'YURTDISI' END) AS tax_type
       FROM packages WHERE id = $1 AND is_active = TRUE`,
      [req.packageId]
    );
    if (pkgRes.rowCount === 0) throw new Error('PACKAGE_NOT_FOUND');

    amount = pkgRes.rows[0].sale_price;
    const costAmount = pkgRes.rows[0].cost_price;
    countryCode = pkgRes.rows[0].country_code as string;
    providerCode = pkgRes.rows[0].provider_code as string;
    externalPackageId = pkgRes.rows[0].external_package_id as string;
    const taxType = pkgRes.rows[0].tax_type;
    if (currentBalance < Number(amount)) {
      throw new Error('INSUFFICIENT_BALANCE');
    }

    // 4. Bakiyeyi PostgreSQL tarafında güvenli şekilde düş
    const updatedWallet = await client.query(
      `UPDATE wallets SET balance = balance - $1, updated_at = NOW() WHERE id = $2 RETURNING balance`,
      [amount, walletId]
    );
    const balanceAfterDebit = updatedWallet.rows[0].balance;

    // 5. İşlemi PENDING olarak kaydet
    const txRes = await client.query(
      `INSERT INTO transactions (idempotency_key, user_id, package_id, target_phone, amount, cost_amount, tax_type, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'PENDING')
       RETURNING id`,
      [req.idempotencyKey, req.userId, req.packageId, req.targetPhone, amount, costAmount, taxType]
    );
    transactionId = txRes.rows[0].id;
    await client.query(
      `INSERT INTO transaction_events (transaction_id, status, note) VALUES ($1, 'PENDING', 'Talep alındı, bakiye düşüldü')`,
      [transactionId]
    );

    // 6. Hesap ekstresine DEBIT kaydı düş
    await client.query(
      `INSERT INTO wallet_ledger (wallet_id, transaction_id, entry_type, amount, balance_after)
       VALUES ($1, $2, 'DEBIT', $3, $4)`,
      [walletId, transactionId, amount, balanceAfterDebit]
    );

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    // Farklı bayiden eşzamanlı aynı anahtar: UNIQUE ihlali temiz hataya çevrilir
    if ((err as { code?: string }).code === '23505') throw new Error('IDEMPOTENCY_KEY_CONFLICT');
    throw err;
  } finally {
    client.release();
  }

  // =========================================================================
  // FAZ 2: HARİCİ SAĞLAYICI ÇAĞRISI (DB Kilidi Kapalı!)
  // =========================================================================
  // İstisna = sonuç BİLİNMİYOR (istek sağlayıcıya ulaşmış olabilir): iade ETME,
  // UNKNOWN_PENDING'e al; recovery.ts sağlayıcıya durum sorarak çözer.
  let providerResult: ProviderCallResult;
  try {
    const liveResult =
      mode === 'SUCCESS'
        ? await dispatchProviderTopup({
            providerCode,
            externalPackageId,
            countryCode,
            targetPhone: req.targetPhone,
            transactionId,
          })
        : null;
    if (liveResult) {
      providerResult = liveResult;
    } else if (process.env.NODE_ENV === 'production') {
      // Üretimde gerçek sağlayıcı yapılandırılmamışsa ASLA sahte SUCCESS üretme; güvenli iade yap.
      providerResult = { ok: false, timeout: false, error: `PROVIDER_NOT_CONFIGURED:${providerCode}` };
    } else {
      providerResult = await callExternalProvider(mode);
    }
  } catch (err) {
    providerResult = {
      ok: false as const,
      timeout: true,
      error: `PROVIDER_CALL_EXCEPTION: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  // =========================================================================
  // FAZ 3: SONUÇLANDIRMA (Başarılı / Otomatik İade / Timeout)
  // DB hatası olursa işlem PENDING kalır (recovery.ts toplar), hata yukarı atılır.
  // Tüm güncellemeler durum korumalıdır: recovery/yönetici işlemi daha önce
  // sonuçlandırmışsa burada ikinci kez sonuçlandırma/iade YAPILMAZ.
  // =========================================================================
  if (req.testHookBeforeFinalize) await req.testHookBeforeFinalize(transactionId);
  const OPEN = `('PENDING', 'UNKNOWN_PENDING')`;
  const finishClient = await pool.connect();
  try {
    const current = async () =>
      (
        await finishClient.query(
          `SELECT id, status, provider_ref, error_message, amount FROM transactions WHERE id = $1`,
          [transactionId]
        )
      ).rows[0];

    if (providerResult.ok) {
      // Durum güncellemesi + olay kaydı tek ifadede (atomik)
      const doneRes = await finishClient.query(
        `WITH u AS (
           UPDATE transactions
           SET status = 'SUCCESS', provider_ref = $1, updated_at = NOW()
           WHERE id = $2 AND status IN ${OPEN}
           RETURNING id, status, provider_ref, amount
         ), e AS (
           INSERT INTO transaction_events (transaction_id, status, note)
           SELECT id, 'SUCCESS', 'Sağlayıcı onayı: ' || provider_ref FROM u
         )
         SELECT id, status, provider_ref, amount FROM u`,
        [providerResult.providerRef, transactionId]
      );
      if (doneRes.rowCount === 0) return { duplicate: false, transaction: await current() };
      return { duplicate: false, transaction: doneRes.rows[0] };
    }

    if (providerResult.timeout) {
      // Timeout durumunda OTOMATİK İADE YAPILMAZ, mutabakat kuyruğuna alınır
      const pendingRes = await finishClient.query(
        `WITH u AS (
           UPDATE transactions
           SET status = 'UNKNOWN_PENDING', error_message = $1, updated_at = NOW()
           WHERE id = $2 AND status = 'PENDING'
           RETURNING id, status, error_message, amount
         ), e AS (
           INSERT INTO transaction_events (transaction_id, status, note)
           SELECT id, 'UNKNOWN_PENDING', error_message FROM u
         )
         SELECT id, status, error_message, amount FROM u`,
        [providerResult.error, transactionId]
      );
      if (pendingRes.rowCount === 0) return { duplicate: false, transaction: await current() };
      return { duplicate: false, transaction: pendingRes.rows[0] };
    }

    // Kesin Hata -> Atomik İade (Refund). Kilit sırası: işlem satırı, sonra cüzdan
    // (recovery.ts ile aynı sıra; kilit çevrimi yok).
    await finishClient.query('BEGIN');
    const locked = await finishClient.query(
      `SELECT status FROM transactions WHERE id = $1 FOR UPDATE`,
      [transactionId]
    );
    if (locked.rows[0].status !== 'PENDING' && locked.rows[0].status !== 'UNKNOWN_PENDING') {
      await finishClient.query('COMMIT');
      return { duplicate: false, transaction: await current() };
    }
    await finishClient.query(`SELECT id FROM wallets WHERE id = $1 FOR UPDATE`, [walletId]);

    const refundWallet = await finishClient.query(
      `UPDATE wallets SET balance = balance + $1, updated_at = NOW() WHERE id = $2 RETURNING balance`,
      [amount, walletId]
    );
    const balanceAfterRefund = refundWallet.rows[0].balance;

    const failedRes = await finishClient.query(
      `UPDATE transactions
       SET status = 'FAILED', error_message = $1, updated_at = NOW()
       WHERE id = $2
       RETURNING id, status, error_message, amount`,
      [providerResult.error, transactionId]
    );

    await finishClient.query(
      `INSERT INTO wallet_ledger (wallet_id, transaction_id, entry_type, amount, balance_after)
       VALUES ($1, $2, 'REFUND', $3, $4)`,
      [walletId, transactionId, amount, balanceAfterRefund]
    );
    await finishClient.query(
      `INSERT INTO transaction_events (transaction_id, status, note) VALUES ($1, 'FAILED', $2)`,
      [transactionId, `Sağlayıcı reddetti, iade edildi: ${providerResult.error}`]
    );

    await finishClient.query('COMMIT');
    return { duplicate: false, transaction: failedRes.rows[0] };
  } catch (err) {
    await finishClient.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    finishClient.release();
  }
}
