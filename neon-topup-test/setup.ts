import { pool } from './db';

// keepOpen: panel gibi uzun ömürlü süreçler için; pool kapatılmaz (varsayılan: kapatılır, eski davranış).
export async function setup(opts: { keepOpen?: boolean } = {}) {
  const client = await pool.connect();
  try {
    console.log('Neon tabloları oluşturuluyor...');

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          email TEXT UNIQUE NOT NULL,
          full_name TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'DEALER',
          created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS wallets (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID UNIQUE NOT NULL REFERENCES users(id),
          currency CHAR(3) NOT NULL DEFAULT 'TRY',
          balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00 CHECK (balance >= 0),
          updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS packages (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          provider_code TEXT NOT NULL,
          country_code CHAR(2) NOT NULL,
          operator_name TEXT NOT NULL,
          external_package_id TEXT NOT NULL,
          title TEXT NOT NULL,
          cost_price NUMERIC(14, 2) NOT NULL,
          sale_price NUMERIC(14, 2) NOT NULL,
          is_active BOOLEAN DEFAULT TRUE
      );

      CREATE TABLE IF NOT EXISTS transactions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          idempotency_key TEXT UNIQUE NOT NULL,
          user_id UUID NOT NULL REFERENCES users(id),
          package_id UUID NOT NULL REFERENCES packages(id),
          target_phone TEXT NOT NULL,
          amount NUMERIC(14, 2) NOT NULL,
          status TEXT NOT NULL,
          provider_ref TEXT,
          error_message TEXT,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS wallet_ledger (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          wallet_id UUID NOT NULL REFERENCES wallets(id),
          transaction_id UUID REFERENCES transactions(id),
          entry_type TEXT NOT NULL,
          amount NUMERIC(14, 2) NOT NULL,
          balance_after NUMERIC(14, 2) NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Recovery / deposit için ek kolonlar (mevcut kurulumlara da uygulanır)
    await client.query(`
      ALTER TABLE transactions ADD COLUMN IF NOT EXISTS reconcile_attempts INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE transactions ADD COLUMN IF NOT EXISTS last_checked_at TIMESTAMPTZ;
      ALTER TABLE wallet_ledger ADD COLUMN IF NOT EXISTS idempotency_key TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS wallet_ledger_wallet_idem_uq
        ON wallet_ledger (wallet_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
      CREATE INDEX IF NOT EXISTS transactions_status_updated_idx ON transactions (status, updated_at);
      CREATE INDEX IF NOT EXISTS transactions_user_created_idx ON transactions (user_id, created_at DESC);
    `);

    // Panel için ek şema: paket kategorisi (EPIN dahil), vergi türü, maliyet/vergi snapshot, banka referansı (çift kredi engeli), durum geçmişi
    await client.query(`
      ALTER TABLE packages ADD COLUMN IF NOT EXISTS category TEXT;
      ALTER TABLE packages DROP CONSTRAINT IF EXISTS packages_category_check;
      ALTER TABLE packages ADD CONSTRAINT packages_category_check
        CHECK (category IS NULL OR category IN ('VOICE','SMS','DATA','MIXED','TOPUP','EPIN'));
      ALTER TABLE packages ADD COLUMN IF NOT EXISTS tax_type TEXT
        CHECK (tax_type IS NULL OR tax_type IN ('OZEL_MATRAH','KDV_20','YURTDISI'));
      ALTER TABLE transactions ADD COLUMN IF NOT EXISTS cost_amount NUMERIC(14, 2);
      ALTER TABLE transactions ADD COLUMN IF NOT EXISTS tax_type TEXT
        CHECK (tax_type IS NULL OR tax_type IN ('OZEL_MATRAH','KDV_20','YURTDISI'));
      ALTER TABLE wallet_ledger ADD COLUMN IF NOT EXISTS note TEXT;
      ALTER TABLE wallet_ledger ADD COLUMN IF NOT EXISTS bank_reference TEXT;
      DROP INDEX IF EXISTS wallet_ledger_wallet_bank_ref_uq;
      CREATE UNIQUE INDEX IF NOT EXISTS wallet_ledger_wallet_bank_ref_upper_uq
        ON wallet_ledger (wallet_id, upper(bank_reference)) WHERE bank_reference IS NOT NULL;
      CREATE TABLE IF NOT EXISTS wallet_deposit_requests (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id),
          amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
          bank_reference TEXT NOT NULL,
          idempotency_key TEXT UNIQUE NOT NULL,
          status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING','APPROVED','REJECTED')),
          receipt_data TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          decided_at TIMESTAMPTZ,
          decided_note TEXT
      );
      CREATE UNIQUE INDEX IF NOT EXISTS wallet_deposit_requests_ref_uq
        ON wallet_deposit_requests (user_id, upper(bank_reference)) WHERE status IN ('PENDING','APPROVED');
      ALTER TABLE wallet_deposit_requests ADD COLUMN IF NOT EXISTS receipt_data TEXT;
      CREATE INDEX IF NOT EXISTS wallet_deposit_requests_status_idx ON wallet_deposit_requests (status, created_at);
      CREATE TABLE IF NOT EXISTS transaction_events (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          transaction_id UUID NOT NULL REFERENCES transactions(id),
          status TEXT NOT NULL,
          note TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS transaction_events_tx_idx ON transaction_events (transaction_id, created_at);

      ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS dealer_code TEXT;
      CREATE UNIQUE INDEX IF NOT EXISTS users_dealer_code_uq ON users (dealer_code) WHERE dealer_code IS NOT NULL;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_pending_secret TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step BIGINT;
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
          token_hash TEXT PRIMARY KEY,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          delivery_mode TEXT NOT NULL DEFAULT 'ADMIN_QUEUE',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL,
          used_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS password_reset_tokens_user_idx ON password_reset_tokens (user_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS user_sessions (
          token_hash TEXT PRIMARY KEY,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ NOT NULL
      );
      CREATE INDEX IF NOT EXISTS user_sessions_user_idx ON user_sessions (user_id);
      CREATE INDEX IF NOT EXISTS user_sessions_expires_idx ON user_sessions (expires_at);
      CREATE TABLE IF NOT EXISTS login_attempts (
          key TEXT PRIMARY KEY,
          count INTEGER NOT NULL DEFAULT 0,
          reset_at TIMESTAMPTZ NOT NULL
      );
      CREATE TABLE IF NOT EXISTS admin_audit_logs (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
          actor_email TEXT NOT NULL,
          action TEXT NOT NULL,
          target_type TEXT NOT NULL,
          target_id TEXT,
          note TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS admin_audit_logs_created_idx ON admin_audit_logs (created_at DESC);
      CREATE TABLE IF NOT EXISTS exchange_rates (
          currency CHAR(3) PRIMARY KEY,
          try_rate NUMERIC(14, 4) NOT NULL CHECK (try_rate > 0),
          markup_pct NUMERIC(6, 2) NOT NULL DEFAULT 8.00 CHECK (markup_pct >= 0),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      ALTER TABLE packages ADD COLUMN IF NOT EXISTS source_currency CHAR(3);
      ALTER TABLE packages ADD COLUMN IF NOT EXISTS source_cost NUMERIC(14, 4);
      CREATE TABLE IF NOT EXISTS favorite_targets (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          label TEXT NOT NULL,
          target_phone TEXT NOT NULL,
          package_id UUID REFERENCES packages(id) ON DELETE SET NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          UNIQUE (user_id, target_phone)
      );
      CREATE INDEX IF NOT EXISTS favorite_targets_user_idx ON favorite_targets (user_id, created_at DESC);
      CREATE TABLE IF NOT EXISTS dealer_applications (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          full_name TEXT NOT NULL,
          company_name TEXT,
          phone TEXT NOT NULL,
          email TEXT NOT NULL,
          city TEXT,
          message TEXT,
          status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','CONTACTED','APPROVED','REJECTED')),
          admin_note TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS dealer_applications_status_idx ON dealer_applications (status, created_at DESC);
    `);

    // Test Bayisi ve Cüzdanı Ekle
    const userRes = await client.query(`
      INSERT INTO users (email, full_name, role)
      VALUES ('test-bayi@panel.local', 'Test Bayi', 'DEALER')
      ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
      RETURNING id;
    `);
    const userId = userRes.rows[0].id;

    // Bayi kodu eksik olan mevcut kullanıcılara sıralı sayısal kod ata (idempotent, 10001'den başlar)
    const missingCodes = await client.query(`SELECT id FROM users WHERE dealer_code IS NULL ORDER BY created_at ASC, id ASC`);
    if (missingCodes.rowCount && missingCodes.rowCount > 0) {
      const maxR = await client.query(
        `SELECT COALESCE(MAX(CASE WHEN dealer_code ~ '^[0-9]+$' THEN dealer_code::bigint ELSE 10000 END), 10000) AS m FROM users`
      );
      let nextCode = Number(maxR.rows[0].m) + 1;
      for (const row of missingCodes.rows) {
        await client.query(`UPDATE users SET dealer_code = $1 WHERE id = $2 AND dealer_code IS NULL`, [String(nextCode++), row.id]);
      }
    }

    // Mevcut bakiye EZİLMEZ. Yeni cüzdan oluşursa başlangıç 100.00 için CREDIT ledger kaydı yazılır.
    // Cüzdan + açılış CREDIT kaydı TEK transaction: yeni oluşumda ya ikisi de var ya da hiçbiri.
    // (Eskiden ledger'sız kalmış bir cüzdan varsa bu adım ona dokunmaz.)
    await client.query('BEGIN');
    try {
      const walletIns = await client.query(
        `
        INSERT INTO wallets (user_id, currency, balance)
        VALUES ($1, 'TRY', 100.00)
        ON CONFLICT (user_id) DO NOTHING
        RETURNING id;
      `,
        [userId]
      );
      if (walletIns.rowCount && walletIns.rowCount > 0) {
        await client.query(
          `INSERT INTO wallet_ledger (wallet_id, entry_type, amount, balance_after)
           VALUES ($1, 'CREDIT', 100.00, 100.00)`,
          [walletIns.rows[0].id]
        );
      }
      await client.query('COMMIT');
    } catch (e) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw e;
    }

    // Örnek Paketler (Best Kontör & Asia Telecom)
    const pkgCheck = await client.query(`SELECT COUNT(*) FROM packages`);
    if (Number(pkgCheck.rows[0].count) === 0) {
      await client.query(`
        INSERT INTO packages (provider_code, country_code, operator_name, external_package_id, title, cost_price, sale_price)
        VALUES
          ('BEST_KONTOR', 'TR', 'Turkcell', 'TCELL_80TL', 'Turkcell 80 TL Yükleme', 76.00, 80.00),
          ('ASIA_TELECOM', 'PK', 'Jazz', 'JAZZ_5GB', 'Pakistan Jazz 5GB Data', 35.00, 40.00);
      `);
    }

    // Bilinen örnek paketlerin kategorisi (boş olanlar; elle verilmiş değerler ezilmez)
    await client.query(`
      UPDATE packages SET category = 'TOPUP' WHERE external_package_id = 'TCELL_80TL' AND category IS NULL;
      UPDATE packages SET category = 'DATA' WHERE external_package_id = 'JAZZ_5GB' AND category IS NULL;
    `);

    // Mevcut paketlerin vergi türü (boş olanlar; elle verilmiş değerler ezilmez)
    await client.query(`
      UPDATE packages SET tax_type = 'OZEL_MATRAH' WHERE country_code = 'TR' AND tax_type IS NULL;
      UPDATE packages SET tax_type = 'YURTDISI' WHERE country_code <> 'TR' AND tax_type IS NULL;
    `);

    console.log('Kurulum tamamlandı. (Yeni cüzdan 100.00 TRY ile açılır; mevcut bakiye korunur.)');
  } finally {
    client.release();
    if (!opts.keepOpen) await pool.end();
  }
}

if (require.main === module) {
  setup().catch((err) => {
    console.error('Kurulum hatası:', err);
    process.exit(1);
  });
}
