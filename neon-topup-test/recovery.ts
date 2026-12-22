import { pool } from './db';
import type { DbClient as PoolClient } from './db';
import { queryConfiguredProviderStatus } from './providers/index';

export type ProviderStatus = 'SUCCESS' | 'FAILED' | 'UNKNOWN';
export interface ProviderStatusResult {
  status: ProviderStatus;
  providerRef?: string;
  error?: string;
}
export interface StuckTx {
  id: string;
  user_id: string;
  target_phone: string;
  amount: string;
  status: string;
  provider_code?: string;
}
export type ProviderStatusFn = (tx: StuckTx) => Promise<ProviderStatusResult>;

// Simüle sağlayıcı durum sorgusu. `mode` test için enjekte edilir.
export async function queryProviderStatus(
  tx: StuckTx,
  mode: ProviderStatus = 'UNKNOWN'
): Promise<ProviderStatusResult> {
  await new Promise((r) => setTimeout(r, 50));
  if (mode === 'SUCCESS') return { status: 'SUCCESS', providerRef: `REF-RECON-${tx.id.slice(0, 8)}` };
  if (mode === 'FAILED') return { status: 'FAILED', error: 'PROVIDER_REPORTED_FAILED' };
  return { status: 'UNKNOWN' };
}

export type Outcome = 'SUCCEEDED' | 'REFUNDED' | 'STILL_UNKNOWN' | 'SKIPPED';

const OPEN_STATUSES = ['PENDING', 'UNKNOWN_PENDING'];

async function inTx<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

// İşlem satırını kilitler. Kilit sırası HER YERDE: işlem satırı -> cüzdan.
// skipLocked: satır başka bir oturumda kilitliyse null döner (o oturum işliyor).
async function lockTx(c: PoolClient, id: string, skipLocked: boolean) {
  const res = await c.query(
    `SELECT id, user_id, amount, status FROM transactions WHERE id = $1 FOR UPDATE${skipLocked ? ' SKIP LOCKED' : ''}`,
    [id]
  );
  return (res.rows[0] as { id: string; user_id: string; amount: string; status: string } | undefined) ?? null;
}

async function applySuccess(c: PoolClient, id: string, providerRef: string) {
  await c.query(
    `UPDATE transactions
     SET status = 'SUCCESS', provider_ref = $1, error_message = NULL, updated_at = NOW(),
         reconcile_attempts = reconcile_attempts + 1, last_checked_at = NOW()
     WHERE id = $2`,
    [providerRef, id]
  );
  await c.query(
    `INSERT INTO transaction_events (transaction_id, status, note) VALUES ($1, 'SUCCESS', $2)`,
    [id, `Mutabakat/onay: ${providerRef}`]
  );
}

// İade: işlem satırı zaten kilitli olmalı. REFUND ledger kaydı varsa bakiyeye dokunmaz.
async function applyRefund(
  c: PoolClient,
  tx: { id: string; user_id: string; amount: string },
  reason: string
) {
  const wallet = await c.query(`SELECT id FROM wallets WHERE user_id = $1 FOR UPDATE`, [tx.user_id]);
  if (wallet.rowCount === 0) throw new Error('WALLET_NOT_FOUND');
  const walletId = wallet.rows[0].id as string;

  const existing = await c.query(
    `SELECT 1 FROM wallet_ledger WHERE transaction_id = $1 AND entry_type = 'REFUND'`,
    [tx.id]
  );
  if (existing.rowCount === 0) {
    const upd = await c.query(
      `UPDATE wallets SET balance = balance + $1, updated_at = NOW() WHERE id = $2 RETURNING balance`,
      [tx.amount, walletId]
    );
    await c.query(
      `INSERT INTO wallet_ledger (wallet_id, transaction_id, entry_type, amount, balance_after)
       VALUES ($1, $2, 'REFUND', $3, $4)`,
      [walletId, tx.id, tx.amount, upd.rows[0].balance]
    );
  }
  await c.query(
    `UPDATE transactions
     SET status = 'FAILED', error_message = $1, updated_at = NOW(),
         reconcile_attempts = reconcile_attempts + 1, last_checked_at = NOW()
     WHERE id = $2`,
    [reason, tx.id]
  );
  await c.query(
    `INSERT INTO transaction_events (transaction_id, status, note) VALUES ($1, 'FAILED', $2)`,
    [tx.id, `İade edildi: ${reason}`]
  );
}

export interface ReconcileOptions {
  pendingOlderThanMinutes?: number;
  limit?: number;
  userId?: string; // yalnız bu bayinin işlemleri (test/izolasyon)
  providerMode?: ProviderStatus; // varsayılan simülatöre enjekte edilen mod
  statusQuery?: ProviderStatusFn; // tam özel sorgu (gerçek sağlayıcı adaptörü)
}
export interface ReconcileItem {
  transactionId: string;
  outcome: Outcome;
  error?: string;
  note?: string; // örn. sağlayıcı sorgu istisnası (iade edilmedi)
}
export interface ReconcileReport {
  scanned: number;
  succeeded: number;
  refunded: number;
  stillUnknown: number;
  skipped: number;
  errors: number;
  items: ReconcileItem[];
}

export async function reconcileStuckTransactions(opts: ReconcileOptions = {}): Promise<ReconcileReport> {
  const minutes = opts.pendingOlderThanMinutes ?? 5;
  const limit = opts.limit ?? 50;
  if (!Number.isFinite(minutes) || minutes < 2) throw new Error('INVALID_PENDING_OLDER_THAN_MINUTES');
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) throw new Error('INVALID_LIMIT');
  const query: ProviderStatusFn =
    opts.statusQuery ??
    (async (tx) => {
      if (!opts.providerMode) {
        const real = await queryConfiguredProviderStatus(tx.provider_code, tx.id);
        if (real) return real;
      }
      return queryProviderStatus(tx, opts.providerMode);
    });

  // 1) Aday listesi (kilitsiz okuma). Kesin karar 3. adımda kilit altında verilir.
  const cand = await pool.query(
    `SELECT t.id, t.user_id, t.target_phone, t.amount, t.status, p.provider_code
     FROM transactions t
     LEFT JOIN packages p ON p.id = t.package_id
     WHERE ($3::uuid IS NULL OR t.user_id = $3::uuid)
       AND (t.status = 'UNKNOWN_PENDING'
            OR (t.status = 'PENDING' AND t.created_at < NOW() - ($1::float8 * INTERVAL '1 minute')))
     ORDER BY t.created_at ASC, t.id ASC
     LIMIT $2`,
    [minutes, limit, opts.userId ?? null]
  );

  const report: ReconcileReport = {
    scanned: cand.rows.length, succeeded: 0, refunded: 0, stillUnknown: 0, skipped: 0, errors: 0, items: [],
  };

  for (const row of cand.rows as StuckTx[]) {
    let note: string | undefined;
    const push = (outcome: Outcome, error?: string) =>
      report.items.push({ transactionId: row.id, outcome, error, note });
    try {
      // 2) Sağlayıcı sorgusu: DB bağlantısı/kilidi YOK. İstisna = UNKNOWN (iade yok).
      let result: ProviderStatusResult;
      try {
        result = await query(row);
      } catch (qerr) {
        note = `PROVIDER_QUERY_EXCEPTION: ${qerr instanceof Error ? qerr.message : String(qerr)}`;
        result = { status: 'UNKNOWN' };
      }
      if (result.status === 'SUCCESS' && !result.providerRef) result = { status: 'UNKNOWN' };

      // 3) Kısa transaction: kilitle, durumu yeniden doğrula, sonuçlandır.
      const outcome = await inTx<Outcome>(async (c) => {
        const tx = await lockTx(c, row.id, true);
        if (!tx || !OPEN_STATUSES.includes(tx.status)) return 'SKIPPED'; // kilitli ya da başkası bitirdi

        if (result.status === 'SUCCESS') {
          await applySuccess(c, tx.id, result.providerRef as string);
          return 'SUCCEEDED';
        }
        if (result.status === 'FAILED') {
          await applyRefund(c, tx, result.error ?? 'PROVIDER_REPORTED_FAILED');
          return 'REFUNDED';
        }
        await c.query(
          `UPDATE transactions SET reconcile_attempts = reconcile_attempts + 1, last_checked_at = NOW() WHERE id = $1`,
          [tx.id]
        );
        await c.query(
          `INSERT INTO transaction_events (transaction_id, status, note) VALUES ($1, $2, 'Mutabakat: sağlayıcı sonucu belirsiz')`,
          [tx.id, tx.status]
        );
        return 'STILL_UNKNOWN';
      });

      push(outcome);
      if (outcome === 'SUCCEEDED') report.succeeded++;
      else if (outcome === 'REFUNDED') report.refunded++;
      else if (outcome === 'STILL_UNKNOWN') report.stillUnknown++;
      else report.skipped++;
    } catch (err) {
      // Bu işlem bir sonraki turda yeniden denenir; diğerleri etkilenmez. Sessiz değil: raporda.
      report.errors++;
      push('SKIPPED', err instanceof Error ? err.message : String(err));
    }
  }
  return report;
}

export interface ManualResult {
  transactionId: string;
  status: string;
  changed: boolean; // false: aynı sonuç zaten uygulanmıştı (idempotent tekrar)
}

// Yönetici: işlemi iade edip FAILED yapar. SUCCESS işlem iade edilemez (hata fırlatır).
export async function refundTransaction(transactionId: string, reason: string): Promise<ManualResult> {
  if (!reason || !reason.trim()) throw new Error('REASON_REQUIRED');
  return inTx(async (c) => {
    const tx = await lockTx(c, transactionId, false);
    if (!tx) throw new Error('TRANSACTION_NOT_FOUND');
    if (tx.status === 'FAILED') return { transactionId, status: 'FAILED', changed: false };
    if (!OPEN_STATUSES.includes(tx.status)) throw new Error(`TRANSACTION_NOT_REFUNDABLE:${tx.status}`);
    await applyRefund(c, tx, `MANUAL_REFUND: ${reason.trim()}`);
    return { transactionId, status: 'FAILED', changed: true };
  });
}

// Yönetici: işlemi SUCCESS yapar. İade edilmiş (FAILED) işlem başarıya çevrilemez.
export async function markTransactionSuccess(transactionId: string, providerRef: string): Promise<ManualResult> {
  if (!providerRef || !providerRef.trim()) throw new Error('PROVIDER_REF_REQUIRED');
  return inTx(async (c) => {
    const tx = await lockTx(c, transactionId, false);
    if (!tx) throw new Error('TRANSACTION_NOT_FOUND');
    if (tx.status === 'SUCCESS') return { transactionId, status: 'SUCCESS', changed: false };
    const refunded = await c.query(
      `SELECT 1 FROM wallet_ledger WHERE transaction_id = $1 AND entry_type = 'REFUND'`,
      [tx.id]
    );
    if (refunded.rowCount && refunded.rowCount > 0) throw new Error('TRANSACTION_ALREADY_REFUNDED');
    if (!OPEN_STATUSES.includes(tx.status)) throw new Error(`TRANSACTION_NOT_MARKABLE:${tx.status}`);
    await applySuccess(c, tx.id, providerRef.trim());
    return { transactionId, status: 'SUCCESS', changed: true };
  });
}
