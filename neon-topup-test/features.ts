import { pool } from './db';

const AMOUNT_RE = /^\d{1,12}(\.\d{1,2})?$/;
const TZ = 'Europe/Istanbul';

function parseAmount(amount: string | number): string {
  const s = typeof amount === 'number' ? (Number.isFinite(amount) ? String(amount) : '') : String(amount).trim();
  if (!AMOUNT_RE.test(s) || Number(s) <= 0) throw new Error('INVALID_AMOUNT');
  return s;
}

function parseDate(v: Date | string | undefined, name: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  if (Number.isNaN(d.getTime())) throw new Error(`INVALID_DATE:${name}`);
  return d.toISOString();
}

function parsePaging(limit: number | undefined, offset: number | undefined, defLimit: number, maxLimit: number) {
  const l = limit ?? defLimit;
  const o = offset ?? 0;
  if (!Number.isInteger(l) || l < 1 || l > maxLimit) throw new Error('INVALID_LIMIT');
  if (!Number.isInteger(o) || o < 0) throw new Error('INVALID_OFFSET');
  return { limit: l, offset: o };
}

export interface DepositResult {
  duplicate: boolean;
  ledgerId: string;
  amount: string;
  balanceAfter: string;
}

function normBankRef(bankReference: string | undefined): string | null {
  const r = bankReference === undefined ? null : bankReference.trim().toUpperCase();
  if (r !== null && (r.length < 3 || r.length > 64)) throw new Error('INVALID_BANK_REFERENCE');
  return r;
}
function normKey(idempotencyKey: string): string {
  const key = (idempotencyKey ?? '').trim();
  if (!key || key.length > 200) throw new Error('INVALID_IDEMPOTENCY_KEY');
  return key;
}

// Açık bir transaction içinde cüzdanı kilitler ve CREDIT yazar (COMMIT/ROLLBACK çağıran tarafın işi).
async function creditInTx(
  client: { query(text: string, params?: unknown[]): Promise<{ rows: any[]; rowCount: number | null }> }, // eslint-disable-line @typescript-eslint/no-explicit-any
  userId: string,
  amt: string,
  key: string,
  bankRef: string | null
): Promise<DepositResult> {
  const w = await client.query(`SELECT id FROM wallets WHERE user_id = $1 FOR UPDATE`, [userId]);
  if (w.rowCount === 0) throw new Error('WALLET_NOT_FOUND');
  const walletId = w.rows[0].id as string;

  // Cüzdan kilidi altında: eşzamanlı aynı anahtar sıraya girer, ikincisi burada duplicate görür.
  const dup = await client.query(
    `SELECT id, amount, balance_after, (amount = $3::numeric) AS same_amount,
            ($4::text IS NULL OR bank_reference IS NOT DISTINCT FROM $4::text) AS same_ref
     FROM wallet_ledger WHERE wallet_id = $1 AND idempotency_key = $2`,
    [walletId, key, amt, bankRef]
  );
  if (dup.rowCount && dup.rowCount > 0) {
    if (!dup.rows[0].same_amount) throw new Error('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_AMOUNT');
    if (!dup.rows[0].same_ref) throw new Error('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REFERENCE');
    return { duplicate: true, ledgerId: dup.rows[0].id, amount: dup.rows[0].amount, balanceAfter: dup.rows[0].balance_after };
  }

  if (bankRef !== null) {
    const br = await client.query(
      `SELECT 1 FROM wallet_ledger WHERE wallet_id = $1 AND upper(bank_reference) = $2`,
      [walletId, bankRef]
    );
    if (br.rowCount && br.rowCount > 0) throw new Error('DUPLICATE_BANK_REFERENCE');
  }

  const upd = await client.query(
    `UPDATE wallets SET balance = balance + $1::numeric, updated_at = NOW() WHERE id = $2 RETURNING balance`,
    [amt, walletId]
  );
  const led = await client.query(
    `INSERT INTO wallet_ledger (wallet_id, entry_type, amount, balance_after, idempotency_key, bank_reference, note)
     VALUES ($1, 'CREDIT', $2::numeric, $3, $4, $5, $6) RETURNING id, amount, balance_after`,
    [walletId, amt, upd.rows[0].balance, key, bankRef, bankRef === null ? null : `Banka ref: ${bankRef}`]
  );
  return { duplicate: false, ledgerId: led.rows[0].id, amount: led.rows[0].amount, balanceAfter: led.rows[0].balance_after };
}

function mapBankRefViolation(err: unknown): never {
  const e = err as { code?: string; constraint?: string };
  // Eşzamanlı aynı referans: UNIQUE indeks ihlali temiz hataya çevrilir
  if (e.code === '23505' && (e.constraint === 'wallet_ledger_wallet_bank_ref_upper_uq' || e.constraint === 'wallet_deposit_requests_ref_uq')) {
    throw new Error('DUPLICATE_BANK_REFERENCE');
  }
  throw err;
}

// Bayi cüzdanına bakiye yükler (CREDIT). Aynı idempotencyKey ile tekrar: bakiye değişmez.
// DİKKAT: doğrulamasız kredi verir; panel bunu YALNIZ onaylı havale talebi için (approveDepositRequest) kullanır.
export async function depositToWallet(
  userId: string,
  amount: string | number,
  idempotencyKey: string,
  bankReference?: string // banka havalesi referansı: aynı cüzdanda (büyük/küçük harf duyarsız) ikinci kez kabul edilmez
): Promise<DepositResult> {
  const amt = parseAmount(amount);
  const key = normKey(idempotencyKey);
  const bankRef = normBankRef(bankReference);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await creditInTx(client, userId, amt, key, bankRef);
    await client.query('COMMIT');
    return r;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    return mapBankRefViolation(err);
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// Havale bildirimi akışı: talep açmak BAKİYEYE DOKUNMAZ; kredi yalnız onayda verilir.
// ---------------------------------------------------------------------------
export interface DepositRequestRow {
  id: string;
  user_id: string;
  amount: string;
  bank_reference: string;
  idempotency_key: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  receipt_data?: string | null;
  created_at: Date | string;
  decided_at: Date | string | null;
  decided_note: string | null;
}
const REQ_COLS = `id, user_id, amount::text AS amount, bank_reference, idempotency_key, status, receipt_data, created_at, decided_at, decided_note`;

export async function createDepositRequest(
  userId: string,
  amount: string | number,
  bankReference: string,
  idempotencyKey: string,
  receiptData?: string | null
): Promise<{ duplicate: boolean; request: DepositRequestRow }> {
  const amt = parseAmount(amount);
  const key = normKey(idempotencyKey);
  const bankRef = normBankRef(bankReference ?? '');
  if (bankRef === null) throw new Error('INVALID_BANK_REFERENCE');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Bayi başına sıralama (aynı bayinin eşzamanlı talepleri)
    const w = await client.query(`SELECT id FROM wallets WHERE user_id = $1 FOR UPDATE`, [userId]);
    if (w.rowCount === 0) throw new Error('WALLET_NOT_FOUND');

    const prev = await client.query(
      `SELECT ${REQ_COLS}, (amount = $2::numeric) AS same_amount, (upper(bank_reference) = $3) AS same_ref
       FROM wallet_deposit_requests WHERE idempotency_key = $1`,
      [key, amt, bankRef]
    );
    if (prev.rowCount && prev.rowCount > 0) {
      const p = prev.rows[0];
      if (p.user_id !== userId) throw new Error('IDEMPOTENCY_KEY_CONFLICT');
      if (!p.same_amount) throw new Error('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_AMOUNT');
      if (!p.same_ref) throw new Error('IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_REFERENCE');
      await client.query('COMMIT');
      const { same_amount: _a, same_ref: _r, ...row } = p; // eslint-disable-line @typescript-eslint/no-unused-vars
      return { duplicate: true, request: row as DepositRequestRow };
    }

    const used = await client.query(
      `SELECT 1 FROM wallet_deposit_requests WHERE user_id = $1 AND upper(bank_reference) = $2 AND status IN ('PENDING','APPROVED')
       UNION ALL
       SELECT 1 FROM wallet_ledger WHERE wallet_id = $3 AND upper(bank_reference) = $2`,
      [userId, bankRef, w.rows[0].id]
    );
    if (used.rowCount && used.rowCount > 0) throw new Error('DUPLICATE_BANK_REFERENCE');

    const ins = await client.query(
      `INSERT INTO wallet_deposit_requests (user_id, amount, bank_reference, idempotency_key, receipt_data)
       VALUES ($1, $2::numeric, $3, $4, $5) RETURNING ${REQ_COLS}`,
      [userId, amt, bankRef, key, receiptData ?? null]
    );
    await client.query('COMMIT');
    return { duplicate: false, request: ins.rows[0] as DepositRequestRow };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    return mapBankRefViolation(err);
  } finally {
    client.release();
  }
}

export async function listDepositRequests(opts: { userId?: string; status?: string; limit?: number } = {}) {
  const { limit } = parsePaging(opts.limit, 0, 100, 500);
  if (opts.status && !['PENDING', 'APPROVED', 'REJECTED'].includes(opts.status)) throw new Error('INVALID_STATUS');
  const res = await pool.query(
    `SELECT r.id, r.user_id, u.email AS user_email, r.amount::text AS amount, r.bank_reference, r.status,
            r.created_at, r.decided_at, r.decided_note, (r.receipt_data IS NOT NULL) AS has_receipt
     FROM wallet_deposit_requests r JOIN users u ON u.id = r.user_id
     WHERE ($1::uuid IS NULL OR r.user_id = $1::uuid) AND ($2::text IS NULL OR r.status = $2::text)
     ORDER BY r.created_at DESC, r.id DESC LIMIT $3`,
    [opts.userId ?? null, opts.status ?? null, limit]
  );
  return res.rows as (Omit<DepositRequestRow, 'idempotency_key' | 'receipt_data'> & { user_email: string; has_receipt: boolean })[];
}

// Tek talebin dekontu (listede taşınmaz). userId verilirse yalnız o bayinin talebi; bulunamazsa null.
export async function getDepositReceipt(requestId: string, userId?: string): Promise<string | null> {
  const res = await pool.query(
    `SELECT receipt_data FROM wallet_deposit_requests WHERE id = $1::uuid AND ($2::uuid IS NULL OR user_id = $2::uuid)`,
    [requestId, userId ?? null]
  );
  return (res.rows[0]?.receipt_data as string | null | undefined) ?? null;
}

// Talep satırı FOR UPDATE ile kilitlenir, durum kilit altında yeniden doğrulanır; kredi + durum güncelleme tek transaction.
export async function approveDepositRequest(requestId: string, note?: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(`SELECT ${REQ_COLS} FROM wallet_deposit_requests WHERE id = $1 FOR UPDATE`, [requestId]);
    if (r.rowCount === 0) throw new Error('DEPOSIT_REQUEST_NOT_FOUND');
    const req = r.rows[0] as DepositRequestRow;
    if (req.status !== 'PENDING') throw new Error(`DEPOSIT_REQUEST_NOT_PENDING:${req.status}`);
    const credit = await creditInTx(client, req.user_id, req.amount, `dep-req:${req.id}`, req.bank_reference.toUpperCase());
    const upd = await client.query(
      `UPDATE wallet_deposit_requests SET status = 'APPROVED', decided_at = NOW(), decided_note = $2 WHERE id = $1 RETURNING ${REQ_COLS}`,
      [req.id, note?.trim() || null]
    );
    await client.query('COMMIT');
    return { request: upd.rows[0] as DepositRequestRow, credit };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    return mapBankRefViolation(err);
  } finally {
    client.release();
  }
}

export async function rejectDepositRequest(requestId: string, note?: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const r = await client.query(`SELECT status FROM wallet_deposit_requests WHERE id = $1 FOR UPDATE`, [requestId]);
    if (r.rowCount === 0) throw new Error('DEPOSIT_REQUEST_NOT_FOUND');
    if (r.rows[0].status !== 'PENDING') throw new Error(`DEPOSIT_REQUEST_NOT_PENDING:${r.rows[0].status}`);
    const upd = await client.query(
      `UPDATE wallet_deposit_requests SET status = 'REJECTED', decided_at = NOW(), decided_note = $2 WHERE id = $1 RETURNING ${REQ_COLS}`,
      [requestId, note?.trim() || null]
    );
    await client.query('COMMIT');
    return { request: upd.rows[0] as DepositRequestRow };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export interface HistoryFilter {
  userId: string;
  status?: string | string[]; // tek durum, virgüllü liste ("SUCCESS,PENDING") ya da dizi
  operator?: string; // tam eşleşme (büyük/küçük harf duyarsız)
  refunded?: boolean; // true: iade (REFUND ledger) kaydı olanlar, false: olmayanlar
  from?: Date | string;
  to?: Date | string;
  phone?: string; // kısmi eşleşme
  limit?: number; // varsayılan 50, en çok 200
  offset?: number;
}

export async function getTransactionHistory(f: HistoryFilter) {
  if (!f.userId) throw new Error('USER_ID_REQUIRED');
  const { limit, offset } = parsePaging(f.limit, f.offset, 50, 200);
  const params: unknown[] = [f.userId];
  const where = ['t.user_id = $1'];

  const statuses = (Array.isArray(f.status) ? f.status : (f.status ?? '').split(','))
    .map((s) => s.trim())
    .filter(Boolean);
  if (statuses.length) {
    params.push(statuses);
    where.push(`t.status = ANY($${params.length}::text[])`);
  }
  if (f.operator) {
    params.push(f.operator);
    where.push(`lower(p.operator_name) = lower($${params.length})`);
  }
  if (f.refunded !== undefined) {
    where.push(`${f.refunded ? '' : 'NOT '}EXISTS (SELECT 1 FROM wallet_ledger rl WHERE rl.transaction_id = t.id AND rl.entry_type = 'REFUND')`);
  }
  const from = parseDate(f.from, 'from');
  if (from) {
    params.push(from);
    where.push(`t.created_at >= $${params.length}::timestamptz`);
  }
  const to = parseDate(f.to, 'to');
  if (to) {
    params.push(to);
    where.push(`t.created_at < $${params.length}::timestamptz`); // üst sınır hariç
  }
  if (f.phone) {
    // LIKE joker karakterleri kaçırılır; değer her zaman parametre
    params.push(`%${f.phone.replace(/[\\%_]/g, (m) => `\\${m}`)}%`);
    where.push(`t.target_phone ILIKE $${params.length} ESCAPE '\\'`);
  }
  params.push(limit, offset);

  const res = await pool.query(
    `SELECT t.id, t.status, t.target_phone, t.amount::text AS amount, t.provider_ref, t.error_message,
            t.reconcile_attempts, t.created_at, t.updated_at, p.title AS package_title,
            p.operator_name AS operator, p.country_code AS country,
            EXISTS (SELECT 1 FROM wallet_ledger rl WHERE rl.transaction_id = t.id AND rl.entry_type = 'REFUND') AS refunded
     FROM transactions t JOIN packages p ON p.id = t.package_id
     WHERE ${where.join(' AND ')}
     ORDER BY t.created_at DESC, t.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );
  return { rows: res.rows, limit, offset };
}

// Tek işlem + durum geçmişi (transaction_events). Olay yoksa (eski kayıt) oluşturma/son durum türetilir.
export async function getTransactionDetail(userId: string, transactionId: string) {
  if (!userId) throw new Error('USER_ID_REQUIRED');
  const res = await pool.query(
    `SELECT t.id, t.status, t.target_phone, t.amount::text AS amount, t.provider_ref, t.error_message,
            t.reconcile_attempts, t.created_at, t.updated_at, p.title AS package_title,
            p.operator_name AS operator, p.country_code AS country,
            EXISTS (SELECT 1 FROM wallet_ledger rl WHERE rl.transaction_id = t.id AND rl.entry_type = 'REFUND') AS refunded
     FROM transactions t JOIN packages p ON p.id = t.package_id
     WHERE t.id = $1 AND t.user_id = $2`,
    [transactionId, userId]
  );
  if (res.rowCount === 0) throw new Error('TRANSACTION_NOT_FOUND');
  const tx = res.rows[0];
  const ev = await pool.query(
    `SELECT status, note, created_at FROM transaction_events WHERE transaction_id = $1 ORDER BY created_at ASC, id ASC`,
    [transactionId]
  );
  let events = ev.rows as { status: string; note: string | null; created_at: Date | string }[];
  let derived = false;
  if (events.length === 0) {
    derived = true;
    events = [{ status: 'PENDING', note: null, created_at: tx.created_at }];
    if (tx.status !== 'PENDING') events.push({ status: tx.status, note: tx.error_message, created_at: tx.updated_at });
  }
  return { transaction: tx, events, eventsDerived: derived };
}

export async function getWalletStatement(
  userId: string,
  range: { from?: Date | string; to?: Date | string; limit?: number; offset?: number } = {}
) {
  const { limit, offset } = parsePaging(range.limit, range.offset, 500, 1000);
  const params: unknown[] = [userId];
  const where = ['w.user_id = $1'];
  const from = parseDate(range.from, 'from');
  if (from) {
    params.push(from);
    where.push(`l.created_at >= $${params.length}::timestamptz`);
  }
  const to = parseDate(range.to, 'to');
  if (to) {
    params.push(to);
    where.push(`l.created_at < $${params.length}::timestamptz`);
  }
  const cond = where.join(' AND ');

  const entries = await pool.query(
    `SELECT l.id, l.entry_type, l.amount::text AS amount, l.balance_after::text AS balance_after,
            l.transaction_id, l.created_at
     FROM wallet_ledger l JOIN wallets w ON w.id = l.wallet_id
     WHERE ${cond}
     ORDER BY l.created_at ASC, l.id ASC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]
  );
  const totals = await pool.query(
    `SELECT COALESCE(SUM(l.amount) FILTER (WHERE l.entry_type = 'CREDIT'), 0)::text AS credit,
            COALESCE(SUM(l.amount) FILTER (WHERE l.entry_type = 'DEBIT'), 0)::text AS debit,
            COALESCE(SUM(l.amount) FILTER (WHERE l.entry_type = 'REFUND'), 0)::text AS refund,
            COUNT(*)::int AS total_entries
     FROM wallet_ledger l JOIN wallets w ON w.id = l.wallet_id
     WHERE ${cond}`,
    params
  );
  return { entries: entries.rows, totals: totals.rows[0], limit, offset };
}

export async function getDashboardSummary(userId: string) {
  const w = await pool.query(`SELECT balance::text AS balance, currency FROM wallets WHERE user_id = $1`, [userId]);
  if (w.rowCount === 0) throw new Error('WALLET_NOT_FOUND');

  const counts = await pool.query(
    `SELECT COUNT(*) FILTER (WHERE status IN ('PENDING', 'UNKNOWN_PENDING'))::int AS pending,
            COUNT(*) FILTER (WHERE status = 'SUCCESS' AND created_at >= NOW() - INTERVAL '30 days')::int AS ok30,
            COUNT(*) FILTER (WHERE status = 'FAILED' AND created_at >= NOW() - INTERVAL '30 days')::int AS failed30
     FROM transactions WHERE user_id = $1`,
    [userId]
  );
  const daily = await pool.query(
    `SELECT to_char(d, 'YYYY-MM-DD') AS day, COALESCE(SUM(t.amount), 0)::text AS volume, COUNT(t.id)::int AS count
     FROM generate_series(
            ((NOW() AT TIME ZONE '${TZ}')::date - 6)::timestamp,
            (NOW() AT TIME ZONE '${TZ}')::date::timestamp,
            INTERVAL '1 day') AS d
     LEFT JOIN transactions t
       ON t.user_id = $1 AND t.status = 'SUCCESS'
      AND (t.created_at AT TIME ZONE '${TZ}')::date = d::date
     GROUP BY d ORDER BY d`,
    [userId]
  );

  const { pending, ok30, failed30 } = counts.rows[0] as { pending: number; ok30: number; failed30: number };
  const finalized = ok30 + failed30;
  const today = daily.rows[daily.rows.length - 1];
  return {
    balance: w.rows[0].balance as string,
    currency: w.rows[0].currency as string,
    todayVolume: today.volume as string, // bugün (İstanbul) SUCCESS toplamı
    pendingCount: pending, // PENDING + UNKNOWN_PENDING
    successRate: finalized === 0 ? null : ((ok30 * 100) / finalized).toFixed(2), // son 30 gün, %
    last7Days: daily.rows as { day: string; volume: string; count: number }[],
  };
}

// ---------------------------------------------------------------------------
// SMMM / Muhasebe & Vergi Raporlama Servisi (salt okunur, bilgi amaçlı)
// ---------------------------------------------------------------------------
export type TaxType = 'OZEL_MATRAH' | 'KDV_20' | 'YURTDISI';

const TAX_ORDER: TaxType[] = ['OZEL_MATRAH', 'KDV_20', 'YURTDISI'];

export interface AccountingTaxBucket {
  taxType: TaxType;
  txCount: number;
  grossSales: string;
  totalCost: string;
  grossMargin: string;
  estimatedVat: string; // Yalnız KDV_20 için iç yüzde (tutar * 20 / 120); diğerleri '0.00' (bilgi amaçlı)
}

export interface AccountingSalesRow {
  id: string;
  created_at: Date | string;
  dealer_email: string;
  tax_type: TaxType;
  country: string;
  operator: string;
  package_title: string;
  target_phone: string;
  sale_amount: string;
  cost_amount: string;
  margin_amount: string;
  estimated_vat: string;
  provider_ref: string | null;
}

export interface AccountingDepositRow {
  id: string;
  created_at: Date | string;
  dealer_email: string;
  amount: string;
  bank_reference: string;
  note: string | null;
}

export interface AccountingReport {
  from: string | null;
  to: string | null;
  byTaxType: AccountingTaxBucket[];
  totals: {
    txCount: number;
    grossSales: string;
    totalCost: string;
    grossMargin: string;
    estimatedVat: string;
    refundedCount: number;
    refundedTotal: string;
    pendingCount: number;
    pendingTotal: string;
    depositCount: number;
    depositTotal: string;
  };
  deposits: AccountingDepositRow[];
  salesRows?: AccountingSalesRow[];
}

function toCents(v: string | number | null | undefined): number {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

function fmtCents(c: number): string {
  return (c / 100).toFixed(2);
}

export async function getAccountingReport(
  opts: { from?: Date | string; to?: Date | string; userId?: string; includeRows?: boolean } = {}
): Promise<AccountingReport> {
  const from = parseDate(opts.from, 'from');
  const to = parseDate(opts.to, 'to');

  const txParams: unknown[] = [];
  const txWhere: string[] = [];
  if (opts.userId) {
    txParams.push(opts.userId);
    txWhere.push(`t.user_id = $${txParams.length}::uuid`);
  }
  if (from) {
    txParams.push(from);
    txWhere.push(`t.created_at >= $${txParams.length}::timestamptz`);
  }
  if (to) {
    txParams.push(to);
    txWhere.push(`t.created_at < $${txParams.length}::timestamptz`);
  }
  const txCond = txWhere.length ? `AND ${txWhere.join(' AND ')}` : '';
  const txCondWhere = txWhere.length ? `WHERE ${txWhere.join(' AND ')}` : '';

  const taxExpr = `COALESCE(t.tax_type, p.tax_type, CASE WHEN p.country_code = 'TR' THEN 'OZEL_MATRAH' ELSE 'YURTDISI' END)`;
  const costExpr = `COALESCE(t.cost_amount, p.cost_price)`;

  // 1) SUCCESS satışların vergi türü bazında özeti
  const bucketRes = await pool.query(
    `SELECT ${taxExpr} AS tax_type,
            COUNT(*)::int AS tx_count,
            COALESCE(SUM(t.amount), 0)::numeric(14,2)::text AS gross_sales,
            COALESCE(SUM(${costExpr}), 0)::numeric(14,2)::text AS total_cost,
            COALESCE(SUM(t.amount - ${costExpr}), 0)::numeric(14,2)::text AS gross_margin,
            CASE WHEN ${taxExpr} = 'KDV_20'
                 THEN ROUND(COALESCE(SUM(t.amount), 0) * 20.0 / 120.0, 2)::numeric(14,2)::text
                 ELSE '0.00'
            END AS estimated_vat
     FROM transactions t
     JOIN packages p ON p.id = t.package_id
     WHERE t.status = 'SUCCESS' ${txCond}
     GROUP BY ${taxExpr}`,
    txParams
  );

  const byMap = new Map<TaxType, AccountingTaxBucket>();
  for (const r of bucketRes.rows) {
    const tt = r.tax_type as TaxType;
    byMap.set(tt, {
      taxType: tt,
      txCount: Number(r.tx_count),
      grossSales: r.gross_sales as string,
      totalCost: r.total_cost as string,
      grossMargin: r.gross_margin as string,
      estimatedVat: r.estimated_vat as string,
    });
  }
  const byTaxType: AccountingTaxBucket[] = TAX_ORDER.map(
    (tt) =>
      byMap.get(tt) ?? {
        taxType: tt,
        txCount: 0,
        grossSales: '0.00',
        totalCost: '0.00',
        grossMargin: '0.00',
        estimatedVat: '0.00',
      }
  );

  // 2) Diğer işlem durumları özeti (iade edilen FAILED ve bekleyenler)
  const otherRes = await pool.query(
    `SELECT COUNT(*) FILTER (WHERE t.status = 'FAILED' AND EXISTS (
              SELECT 1 FROM wallet_ledger rl WHERE rl.transaction_id = t.id AND rl.entry_type = 'REFUND'
            ))::int AS refunded_count,
            COALESCE(SUM(t.amount) FILTER (WHERE t.status = 'FAILED' AND EXISTS (
              SELECT 1 FROM wallet_ledger rl WHERE rl.transaction_id = t.id AND rl.entry_type = 'REFUND'
            )), 0)::numeric(14,2)::text AS refunded_total,
            COUNT(*) FILTER (WHERE t.status IN ('PENDING', 'UNKNOWN_PENDING'))::int AS pending_count,
            COALESCE(SUM(t.amount) FILTER (WHERE t.status IN ('PENDING', 'UNKNOWN_PENDING')), 0)::numeric(14,2)::text AS pending_total
     FROM transactions t
     ${txCondWhere}`,
    txParams
  );
  const other = otherRes.rows[0] as {
    refunded_count: number;
    refunded_total: string;
    pending_count: number;
    pending_total: string;
  };

  // 3) Banka referanslı onaylı havale girişleri (wallet_ledger)
  const depParams: unknown[] = [];
  const depWhere = [`l.entry_type = 'CREDIT'`, `l.bank_reference IS NOT NULL`];
  if (opts.userId) {
    depParams.push(opts.userId);
    depWhere.push(`w.user_id = $${depParams.length}::uuid`);
  }
  if (from) {
    depParams.push(from);
    depWhere.push(`l.created_at >= $${depParams.length}::timestamptz`);
  }
  if (to) {
    depParams.push(to);
    depWhere.push(`l.created_at < $${depParams.length}::timestamptz`);
  }
  const depCond = depWhere.join(' AND ');

  const depTotalsRes = await pool.query(
    `SELECT COUNT(*)::int AS dep_count,
            COALESCE(SUM(l.amount), 0)::numeric(14,2)::text AS dep_total
     FROM wallet_ledger l
     JOIN wallets w ON w.id = l.wallet_id
     WHERE ${depCond}`,
    depParams
  );
  const depRowsRes = await pool.query(
    `SELECT l.id, l.created_at, u.email AS dealer_email,
            l.amount::numeric(14,2)::text AS amount,
            l.bank_reference, l.note
     FROM wallet_ledger l
     JOIN wallets w ON w.id = l.wallet_id
     JOIN users u ON u.id = w.user_id
     WHERE ${depCond}
     ORDER BY l.created_at ASC, l.id ASC
     LIMIT 5000`,
    depParams
  );

  // 4) İsteğe bağlı satış detay satırları (CSV dökümü için)
  let salesRows: AccountingSalesRow[] | undefined;
  if (opts.includeRows) {
    const rowsRes = await pool.query(
      `SELECT t.id, t.created_at, u.email AS dealer_email,
              ${taxExpr} AS tax_type,
              p.country_code AS country,
              p.operator_name AS operator,
              p.title AS package_title,
              t.target_phone,
              t.amount::numeric(14,2)::text AS sale_amount,
              ${costExpr}::numeric(14,2)::text AS cost_amount,
              (t.amount - ${costExpr})::numeric(14,2)::text AS margin_amount,
              CASE WHEN ${taxExpr} = 'KDV_20'
                   THEN ROUND(t.amount * 20.0 / 120.0, 2)::numeric(14,2)::text
                   ELSE '0.00'
              END AS estimated_vat,
              t.provider_ref
       FROM transactions t
       JOIN packages p ON p.id = t.package_id
       JOIN users u ON u.id = t.user_id
       WHERE t.status = 'SUCCESS' ${txCond}
       ORDER BY t.created_at ASC, t.id ASC
       LIMIT 5000`,
      txParams
    );
    salesRows = rowsRes.rows as AccountingSalesRow[];
  }

  let txCount = 0;
  let grossCents = 0;
  let costCents = 0;
  let marginCents = 0;
  let vatCents = 0;
  for (const b of byTaxType) {
    txCount += b.txCount;
    grossCents += toCents(b.grossSales);
    costCents += toCents(b.totalCost);
    marginCents += toCents(b.grossMargin);
    vatCents += toCents(b.estimatedVat);
  }

  return {
    from,
    to,
    byTaxType,
    totals: {
      txCount,
      grossSales: fmtCents(grossCents),
      totalCost: fmtCents(costCents),
      grossMargin: fmtCents(marginCents),
      estimatedVat: fmtCents(vatCents),
      refundedCount: Number(other.refunded_count),
      refundedTotal: other.refunded_total,
      pendingCount: Number(other.pending_count),
      pendingTotal: other.pending_total,
      depositCount: Number(depTotalsRes.rows[0].dep_count),
      depositTotal: depTotalsRes.rows[0].dep_total as string,
    },
    deposits: depRowsRes.rows as AccountingDepositRow[],
    ...(salesRows !== undefined ? { salesRows } : {}),
  };
}
