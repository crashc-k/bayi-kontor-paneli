// API uçları regresyon testi: npm run test:routes (bellek içi PGlite, .env okunmaz).
// NOT: PGlite tek bağlantıdır; "eşzamanlı" istekler yalnız ifadeler arasında iç içe geçer.
// Gerçek Postgres satır kilidi altındaki paralellik burada kanıtlanmaz.
import assert from "node:assert/strict";

delete process.env.DATABASE_URL;
process.env.DB_MODE = "local";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function main() {
  const { pool } = await import("@shared/db");
  const { ensureReady } = await import("./bootstrap");
  const { createSession, hashPassword } = await import("./auth");
  const { currentTotp } = await import("./totp");
  const login = await import("../app/api/auth/login/route");
  const twofa = await import("../app/api/auth/2fa/route");
  const profit = await import("../app/api/reports/profit/route");
  const deposit = await import("../app/api/wallet/deposit/route");
  const receipt = await import("../app/api/wallet/deposit/[id]/receipt/route");
  const statement = await import("../app/api/wallet/statement/route");
  const health = await import("../app/api/health/route");
  const cron = await import("../app/api/cron/reconcile/route");

  const dealerId = await ensureReady();
  const userId = async (email: string) => (await pool.query(`SELECT id FROM users WHERE email = $1`, [email])).rows[0].id as string;
  const newDealer = async (email: string) => {
    const u = await pool.query(
      `INSERT INTO users (email, full_name, role, password_hash) VALUES ($1, 'Test', 'DEALER', $2) RETURNING id`,
      [email, hashPassword("sifre-12345")]
    );
    await pool.query(`INSERT INTO wallets (user_id, currency, balance) VALUES ($1, 'TRY', 0)`, [u.rows[0].id]);
    return u.rows[0].id as string;
  };
  const cookie = async (id: string) => `bk_session=${(await createSession(id)).token}`;
  const get = (path: string, c?: string) => new Request(`http://test.local${path}`, { headers: c ? { cookie: c } : {} });
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    new Request(`http://test.local${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    });
  const body = async (r: Response) => (await r.json()) as Json;

  const dealer = await cookie(dealerId);
  const admin = await cookie(await userId("admin@panel.local"));

  // 1) Maliyet ve kâr yalnız ADMIN'e
  {
    const keys = (v: unknown): string[] =>
      v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : [];
    const d = await body(await profit.GET(get("/api/reports/profit", dealer)));
    assert.equal(d.scope, "self");
    assert.ok(d.summary.txCount > 0 && d.byOperator.length > 1 && d.byCategory.length > 0);
    assert.deepEqual(keys(d).filter((k) => /cost|profit|margin/i.test(k)), []);
    for (const list of [d.byOperator, d.byCategory]) {
      const sales = list.map((r: Json) => Number(r.gross_sales));
      assert.deepEqual(sales, [...sales].sort((a, b) => b - a), "bayide sıralama satış hacmine göre olmalı");
    }
    const a = await body(await profit.GET(get("/api/reports/profit", admin)));
    assert.ok(a.summary.totalCost && a.summary.netProfit && a.byOperator[0].total_cost && a.byDealer.length > 0);
    console.log("[GEÇTİ] 1: bayi raporunda maliyet/kâr yok, yönetici raporunda var");
  }

  const doLogin = (email: string, password: string, ip: string, totpCode?: string) =>
    login.POST(post("/api/auth/login", { email, password, totpCode }, { "x-forwarded-for": ip }));
  const wrongCode = (secret: string) => {
    for (let n = 0; ; n++) {
      const c = String(n).padStart(6, "0");
      if (c !== currentTotp(secret)) return c;
    }
  };
  const totpRow = async (id: string) =>
    (await pool.query(`SELECT totp_secret, totp_enabled FROM users WHERE id = $1`, [id])).rows[0];
  const resetAttempts = () => pool.query(`DELETE FROM login_attempts`);

  // 2) 2FA açıkken setup mevcut kodu ister; yeni anahtar doğrulanana kadar eskisi etkin
  {
    const id = await newDealer("totp@panel.local");
    const c = await cookie(id);
    const act = (b: Json) => twofa.POST(post("/api/auth/2fa", b, { cookie: c }));
    const first = (await body(await act({ action: "setup" }))).secret as string;
    assert.equal((await act({ action: "enable", code: currentTotp(first) })).status, 200);

    for (const code of [undefined, wrongCode(first)]) {
      const r = await act({ action: "setup", code });
      assert.equal(r.status, 400, "kodsuz/yanlış kodla setup reddedilmeli");
      assert.deepEqual(await totpRow(id), { totp_secret: first, totp_enabled: true });
    }
    const r = await act({ action: "setup", code: currentTotp(first) });
    assert.equal(r.status, 200);
    const second = (await body(r)).secret as string;
    assert.notEqual(second, first);
    assert.deepEqual(await totpRow(id), { totp_secret: first, totp_enabled: true });
    assert.equal((await doLogin("totp@panel.local", "sifre-12345", "10.0.2.1")).status, 401);
    assert.equal((await doLogin("totp@panel.local", "sifre-12345", "10.0.2.1", currentTotp(first))).status, 200);
    assert.equal((await act({ action: "enable", code: currentTotp(second) })).status, 200);
    assert.deepEqual(await totpRow(id), { totp_secret: second, totp_enabled: true });
    console.log("[GEÇTİ] 2: açık 2FA kodsuz kapanmıyor, anahtar değişimi doğrulamayla");

    // 2FA uçlarında kod denemesi sınırlı
    await resetAttempts();
    for (const action of ["disable", "setup"]) {
      await resetAttempts();
      const statuses: number[] = [];
      for (let i = 0; i < 11; i++) statuses.push((await act({ action, code: wrongCode(second) })).status);
      assert.deepEqual(statuses, [...Array(10).fill(400), 429], action);
      assert.equal((await act({ action, code: currentTotp(second) })).status, 429, "sınır dolunca doğru kod da beklemeli");
    }
    await resetAttempts();
    assert.equal((await act({ action: "disable", code: currentTotp(second) })).status, 200);
    console.log("[GEÇTİ] 3a: 2FA kod denemeleri sınırlı");
  }

  // 3) Giriş deneme sayacı
  {
    await resetAttempts();
    await newDealer("limit@panel.local");
    const all = await Promise.all(Array.from({ length: 30 }, () => doLogin("limit@panel.local", "yanlis", "10.0.3.1")));
    assert.equal(all.filter((r) => r.status === 401).length, 10, "en çok 10 parola denenmeli");
    assert.equal(all.filter((r) => r.status === 429).length, 20);

    const id = await newDealer("limit2@panel.local");
    const c = await cookie(id);
    const act = (b: Json) => twofa.POST(post("/api/auth/2fa", b, { cookie: c }));
    const secret = (await body(await act({ action: "setup" }))).secret as string;
    await act({ action: "enable", code: currentTotp(secret) });
    const attempts = () => pool.query(`SELECT count FROM login_attempts WHERE key = '10.0.3.2|limit2@panel.local'`);
    for (let i = 0; i < 9; i++) {
      assert.equal((await doLogin("limit2@panel.local", "sifre-12345", "10.0.3.2", wrongCode(secret))).status, 401);
    }
    assert.equal((await attempts()).rows[0].count, 9, "parola doğru + TOTP yanlış sayacı sıfırlamamalı");
    assert.equal((await doLogin("limit2@panel.local", "sifre-12345", "10.0.3.2", currentTotp(secret))).status, 200);
    assert.equal((await attempts()).rows.length, 0, "başarılı giriş sıfırlamalı");
    console.log("[GEÇTİ] 3b: sayaç parola denemesinden önce artıyor, yalnız tam başarıda sıfırlanıyor");
  }

  // 6) Dekont: listede yok, ayrı uçtan yetkili indirme
  const statementUser = await newDealer("dekont-diger@panel.local");
  {
    const bytes = Buffer.from("dekont-icerigi");
    const created = await body(
      await deposit.POST(
        post(
          "/api/wallet/deposit",
          { amount: "10.00", bankReference: "ROUTE-REF-1", idempotencyKey: "route-test-key-1", receiptData: `data:image/png;base64,${bytes.toString("base64")}` },
          { cookie: dealer }
        )
      )
    );
    const id = created.request.id as string;
    for (const c of [dealer, admin]) {
      const list = await body(await deposit.GET(get("/api/wallet/deposit", c)));
      const item = list.requests.find((r: Json) => r.id === id);
      assert.equal(item.hasReceipt, true);
      assert.equal(item.receiptData, undefined);
      const res = await receipt.GET(get(`/api/wallet/deposit/${id}/receipt`, c), { params: Promise.resolve({ id }) });
      assert.equal(res.status, 200);
      assert.equal(res.headers.get("content-type"), "image/png");
      assert.deepEqual(Buffer.from(await res.arrayBuffer()), bytes);
    }
    const other = await cookie(statementUser);
    assert.equal((await receipt.GET(get("/x", other), { params: Promise.resolve({ id }) })).status, 404);
    assert.equal((await receipt.GET(get("/x"), { params: Promise.resolve({ id }) })).status, 401);
    console.log("[GEÇTİ] 6: dekont yöneticiye ve sahibine açık, başkasına kapalı");
  }

  // 7) CSV ekstre 1000 kayıtta kesilmez
  {
    await pool.query(
      `INSERT INTO wallet_ledger (wallet_id, entry_type, amount, balance_after, note, created_at)
       SELECT w.id, 'CREDIT', 1, g, 'satir-' || g, NOW() - ((2500 - g) * INTERVAL '1 second')
       FROM wallets w, generate_series(1, 2500) g WHERE w.user_id = $1`,
      [statementUser]
    );
    const res = await statement.GET(get("/api/wallet/statement?format=csv", await cookie(statementUser)));
    const lines = (await res.text()).trim().split("\r\n");
    assert.equal(lines.length, 2501);
    assert.equal(new Set(lines.slice(1).map((l) => l.split(",")[4])).size, 2500);
    assert.ok(lines[2500].includes("satir-2500"));
    console.log("[GEÇTİ] 7: CSV ekstre 2500 hareketin tümünü veriyor");
  }

  // 4 + 5) Üretim yapılandırması
  {
    const env = process.env as Record<string, string | undefined>;
    const prevEnv = env.NODE_ENV;
    const prevSecret = env.CRON_SECRET;
    const realError = console.error;
    const logged: string[] = [];
    console.error = (...a: unknown[]) => void logged.push(a.map(String).join(" "));
    try {
      env.NODE_ENV = "production";
      delete env.CRON_SECRET;
      await assert.rejects(() => ensureReady(), /DATABASE_URL/);
      assert.equal((await health.GET()).status, 500);
      assert.equal((await cron.GET(get("/api/cron/reconcile"))).status, 401);
      assert.ok(logged.some((l) => l.includes("CRON_SECRET")));
    } finally {
      console.error = realError;
      env.NODE_ENV = prevEnv;
      if (prevSecret !== undefined) env.CRON_SECRET = prevSecret;
    }
    assert.equal((await health.GET()).status, 200);
    console.log("[GEÇTİ] 4: üretimde DATABASE_URL yoksa hata; 5: CRON_SECRET yoksa uç kapalı ve loglanıyor");
  }
  process.exit(0);
}

main().catch((e) => {
  console.error("ROTA TESTİ BAŞARISIZ:", e);
  process.exit(1);
});
