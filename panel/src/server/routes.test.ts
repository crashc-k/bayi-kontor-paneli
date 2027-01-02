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
  const crypto = await import("node:crypto");
  const login = await import("../app/api/auth/login/route");
  const register = await import("../app/api/auth/register/route");
  const changePwd = await import("../app/api/auth/change-password/route");
  const forgotPwd = await import("../app/api/auth/forgot-password/route");
  const resetPwd = await import("../app/api/auth/reset-password/route");
  const adminUsersPwd = await import("../app/api/admin/users/password/route");
  const topup = await import("../app/api/topup/route");
  const twofa = await import("../app/api/auth/2fa/route");
  const profit = await import("../app/api/reports/profit/route");
  const deposit = await import("../app/api/wallet/deposit/route");
  const receipt = await import("../app/api/wallet/deposit/[id]/receipt/route");
  const statement = await import("../app/api/wallet/statement/route");
  const health = await import("../app/api/health/route");
  const publicStats = await import("../app/api/public/stats/route");
  const publicCatalog = await import("../app/api/public/catalog/route");
  const publicApps = await import("../app/api/public/dealer-applications/route");
  const adminApps = await import("../app/api/admin/dealer-applications/route");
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
  // Yeni zaman adımına geçilmiş gibi: aynı kod penceresinde ardışık işlem yapabilmek için.
  const freshStep = () => pool.query(`UPDATE users SET totp_last_step = NULL`);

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
    await freshStep();
    const r = await act({ action: "setup", code: currentTotp(first) });
    assert.equal(r.status, 200);
    const second = (await body(r)).secret as string;
    assert.notEqual(second, first);
    assert.deepEqual(await totpRow(id), { totp_secret: first, totp_enabled: true });
    assert.equal((await doLogin("totp@panel.local", "sifre-12345", "10.0.2.1")).status, 401);
    await freshStep();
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
    await freshStep();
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
    await freshStep();
    assert.equal((await doLogin("limit2@panel.local", "sifre-12345", "10.0.3.2", currentTotp(secret))).status, 200);
    assert.equal((await attempts()).rows.length, 0, "başarılı giriş sıfırlamalı");
    console.log("[GEÇTİ] 3b: sayaç parola denemesinden önce artıyor, yalnız tam başarıda sıfırlanıyor");
  }

  // 3c) Hesap sınırı IP'den bağımsız
  {
    await resetAttempts();
    await newDealer("hesap@panel.local");
    const count = async (key: string) =>
      (await pool.query(`SELECT count FROM login_attempts WHERE key = $1`, [key])).rows[0]?.count;
    const spray = async (email: string) => {
      const res = await Promise.all(Array.from({ length: 40 }, (_, i) => doLogin(email, "yanlis", `10.1.0.${i + 1}`)));
      const out = await Promise.all(res.map(async (r) => `${r.status} ${JSON.stringify(await body(r))}`));
      return out.sort();
    };
    const known = await spray("hesap@panel.local");
    assert.equal(known.filter((s) => s.startsWith("401")).length, 30, "hesap başına en çok 30 parola denenmeli");
    assert.equal(known.filter((s) => s.startsWith("429")).length, 10);
    assert.equal((await doLogin("HESAP@panel.local", "sifre-12345", "10.1.1.1")).status, 429, "sınır dolunca doğru parola da beklemeli");
    assert.deepEqual(await spray("kayitsiz@panel.local"), known, "kayıtsız e-posta aynı yanıtı vermeli");

    // Tek IP'nin engellenen istekleri hesap sayacını şişirmez; IP olmayan başlık anahtara girmez.
    await resetAttempts();
    for (let i = 0; i < 40; i++) await doLogin("hesap@panel.local", "yanlis", "10.1.2.1");
    assert.equal(await count("acct|hesap@panel.local"), 10);
    await doLogin("hesap@panel.local", "yanlis", "acct");
    assert.equal(await count("local|hesap@panel.local"), 1);
    assert.equal(await count("acct|hesap@panel.local"), 11);

    // Başarılı giriş iki sayacı da sıfırlar.
    assert.equal((await doLogin("hesap@panel.local", "sifre-12345", "10.1.3.1")).status, 200);
    assert.equal(await count("acct|hesap@panel.local"), undefined);
    assert.equal(await count("10.1.3.1|hesap@panel.local"), undefined);
    console.log("[GEÇTİ] 3c: hesap başına IP'den bağımsız sınır; kayıtsız e-posta aynı yanıt");
  }

  // 3d) TOTP kodu bir kez geçer
  {
    await resetAttempts();
    const id = await newDealer("tekkod@panel.local");
    const c = await cookie(id);
    const act = (b: Json) => twofa.POST(post("/api/auth/2fa", b, { cookie: c }));
    const enter = (code: string) => doLogin("tekkod@panel.local", "sifre-12345", "10.2.0.1", code);
    const lastStep = async () => (await pool.query(`SELECT totp_last_step FROM users WHERE id = $1`, [id])).rows[0].totp_last_step;
    const secret = (await body(await act({ action: "setup" }))).secret as string;
    const enableCode = currentTotp(secret);
    assert.equal((await act({ action: "enable", code: enableCode })).status, 200);
    for (const r of [await enter(enableCode), await act({ action: "disable", code: enableCode }), await act({ action: "setup", code: enableCode })]) {
      assert.equal((await body(r)).error.code, "INVALID_TOTP_CODE", "etkinleştirmede kullanılan kod tekrar geçmemeli");
    }

    await resetAttempts();
    await freshStep();
    const code = currentTotp(secret);
    assert.equal((await enter(code)).status, 200);
    assert.equal((await enter(code)).status, 401, "aynı kodla ikinci giriş reddedilmeli");
    assert.equal((await enter(currentTotp(secret, -1))).status, 401, "daha eski adımın kodu geçmemeli");
    assert.equal((await act({ action: "disable", code })).status, 400, "girişte kullanılan kod 2FA ucunda geçmemeli");

    await resetAttempts();
    await freshStep();
    const twin = currentTotp(secret);
    const statuses = (await Promise.all([enter(twin), enter(twin)])).map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 401], "eşzamanlı iki istekten yalnız biri geçmeli");

    // Anahtar değişince adım yeni anahtarın koduyla yeniden başlar; kapatınca silinir.
    await resetAttempts();
    await freshStep();
    const next = (await body(await act({ action: "setup", code: currentTotp(secret) }))).secret as string;
    await pool.query(`UPDATE users SET totp_last_step = 9000000000 WHERE id = $1`, [id]);
    assert.equal((await act({ action: "enable", code: currentTotp(next) })).status, 200);
    assert.ok(Number(await lastStep()) < 9000000000);
    assert.equal((await act({ action: "disable", code: currentTotp(next, 1) })).status, 200);
    assert.equal(await lastStep(), null);
    console.log("[GEÇTİ] 3d: TOTP kodu girişte ve 2FA uçlarında bir kez geçiyor");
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

    // DATABASE_URL olsa da yerel mod seçilmişse üretimde reddedilir.
    try {
      console.error = () => {};
      env.NODE_ENV = "production";
      env.DATABASE_URL = "postgres://test.invalid/db";
      assert.equal((await health.GET()).status, 500);
      await assert.rejects(() => ensureReady(), /DB_MODE/);
      await assert.rejects(() => pool.query("SELECT 1"), /üretimde/);
      await assert.rejects(() => pool.connect(), /üretimde/);
    } finally {
      console.error = realError;
      env.NODE_ENV = prevEnv;
      delete env.DATABASE_URL;
    }
    assert.equal((await health.GET()).status, 200);
    console.log("[GEÇTİ] 4: üretimde DATABASE_URL yoksa hata; 5: CRON_SECRET yoksa uç kapalı ve loglanıyor");
  }

  // 8) Kayıt, izleyici kilidi, bayi kodu, beni hatırla, zorunlu şifre değişimi, admin öz-şifre ve sıfırlama
  {
    await resetAttempts();
    // 8a) Açık kayıt VIEWER + 0 bakiye + sayısal bayi kodu
    const regRes = await register.POST(
      post(
        "/api/auth/register",
        {
          fullName: "İzleyici Demo",
          email: "izleyici-test@panel.local",
          password: "demo-password-1",
          confirmPassword: "demo-password-1",
          role: "ADMIN", // yok sayılmalı
        },
        { "x-forwarded-for": "10.9.0.1" }
      )
    );
    assert.equal(regRes.status, 201);
    const regBody = await body(regRes);
    assert.equal(regBody.user.role, "VIEWER");
    assert.match(regBody.user.dealerCode, /^\d{5,}$/);
    const viewerId = regBody.user.id as string;
    const viewerCode = regBody.user.dealerCode as string;
    const viewerBal = (await pool.query(`SELECT balance::text AS b FROM wallets WHERE user_id = $1`, [viewerId])).rows[0].b;
    assert.equal(viewerBal, "0.00");

    // 8b) VIEWER yazma uçlarında 403 READ_ONLY_ACCOUNT
    const viewerCookie = await cookie(viewerId);
    const topupRes = await topup.POST(
      post(
        "/api/topup",
        { packageId: "00000000-0000-0000-0000-000000000001", phone: "05321112233", idempotencyKey: "viewer-block-key-01" },
        { cookie: viewerCookie }
      )
    );
    assert.equal(topupRes.status, 403);
    assert.equal((await body(topupRes)).error.code, "READ_ONLY_ACCOUNT");
    const depRes = await deposit.POST(
      post(
        "/api/wallet/deposit",
        { amount: "100", bankReference: "REF-VIEWER-1", idempotencyKey: "viewer-dep-key-01" },
        { cookie: viewerCookie }
      )
    );
    assert.equal(depRes.status, 403);
    assert.equal((await body(depRes)).error.code, "READ_ONLY_ACCOUNT");

    // 8c) Bayi kodu ile giriş + rememberMe süresi
    const loginLong = await login.POST(
      post("/api/auth/login", { identifier: viewerCode, password: "demo-password-1", rememberMe: true }, { "x-forwarded-for": "10.9.0.2" })
    );
    assert.equal(loginLong.status, 200);
    assert.ok((loginLong.headers.get("set-cookie") ?? "").includes("Max-Age=2592000"));
    const loginShort = await login.POST(
      post("/api/auth/login", { identifier: viewerCode, password: "demo-password-1", rememberMe: false }, { "x-forwarded-for": "10.9.0.3" })
    );
    assert.equal(loginShort.status, 200);
    assert.ok((loginShort.headers.get("set-cookie") ?? "").includes("Max-Age=43200"));

    // 8d) Sunucu tarafı must_change_password kilidi
    await pool.query(`UPDATE users SET must_change_password = TRUE WHERE id = $1`, [viewerId]);
    const blockedRes = await profit.GET(get("/api/reports/profit", viewerCookie));
    assert.equal(blockedRes.status, 403);
    assert.equal((await body(blockedRes)).error.code, "PASSWORD_CHANGE_REQUIRED");
    const changedRes = await changePwd.POST(
      post(
        "/api/auth/change-password",
        { currentPassword: "demo-password-1", newPassword: "demo-password-2", confirmPassword: "demo-password-2" },
        { cookie: viewerCookie }
      )
    );
    assert.equal(changedRes.status, 200);
    assert.equal((await profit.GET(get("/api/reports/profit", viewerCookie))).status, 200);

    // 8e) Admin kendi şifresini admin uç noktasından değiştiremez
    const adminId = await userId("admin@panel.local");
    const selfReset = await adminUsersPwd.POST(
      post("/api/admin/users/password", { userId: adminId, password: crypto.randomBytes(12).toString("base64url") }, { cookie: admin })
    );
    assert.equal(selfReset.status, 400);
    assert.equal((await body(selfReset)).error.code, "USE_SELF_PASSWORD_CHANGE");

    // 8f) Forgot / Reset password (token sızmaz, reset eski oturumu düşürür)
    const fpRes = await forgotPwd.POST(
      post("/api/auth/forgot-password", { identifier: viewerCode }, { "x-forwarded-for": "10.9.0.4" })
    );
    assert.equal(fpRes.status, 200);
    const fpBody = await body(fpRes);
    assert.equal(fpBody.token, undefined);
    const knownToken = crypto.randomBytes(24).toString("base64url");
    const knownHash = crypto.createHash("sha256").update(knownToken).digest("hex");
    await pool.query(
      `INSERT INTO password_reset_tokens (token_hash, user_id, delivery_mode, expires_at)
       VALUES ($1, $2, 'ADMIN_QUEUE', NOW() + INTERVAL '30 minutes')`,
      [knownHash, viewerId]
    );
    const rpRes = await resetPwd.POST(
      post(
        "/api/auth/reset-password",
        { token: knownToken, newPassword: "demo-password-3", confirmPassword: "demo-password-3" },
        { "x-forwarded-for": "10.9.0.5" }
      )
    );
    assert.equal(rpRes.status, 200);
    assert.equal((await profit.GET(get("/api/reports/profit", viewerCookie))).status, 401, "eski oturum kapanmalı");
    const afterReset = await login.POST(
      post("/api/auth/login", { identifier: viewerCode, password: "demo-password-3" }, { "x-forwarded-for": "10.9.0.6" })
    );
    assert.equal(afterReset.status, 200);

    console.log("[GEÇTİ] 8: kayıt, izleyici kilidi, bayi kodu, beni hatırla, zorunlu şifre değişimi, admin öz-şifre ve sıfırlama");
  }

  // 9) Oturumsuz genel istatistik: yalnız sayılar döner, maliyet veya kullanıcı alanı yok
  {
    const sr = await publicStats.GET();
    assert.equal(sr.status, 200);
    const sb = await body(sr);
    assert.ok(typeof sb.activePackages === "number" && sb.activePackages > 0);
    assert.ok(typeof sb.operatorCount === "number" && sb.operatorCount > 0);
    assert.ok(typeof sb.countryCount === "number" && sb.countryCount > 0);
    assert.equal("cost" in sb, false);
    assert.equal("users" in sb, false);
    console.log("[GEÇTİ] 9: public stats oturumsuz, yalnız güvenli sayılar döner");
  }

  // 10) Halka açık katalog (maliyet/sağlayıcı gizli) ve bayilik başvuru akışı (yetki kontrolü dahil)
  {
    const cr = await publicCatalog.GET(get("/api/public/catalog?type=domestic"));
    assert.equal(cr.status, 200);
    const cb = await body(cr);
    assert.ok(Array.isArray(cb.packages) && cb.packages.length > 0);
    for (const p of cb.packages as Json[]) {
      assert.equal("cost_price" in p, false);
      assert.equal("source_cost" in p, false);
      assert.equal("provider_code" in p, false);
      assert.equal(typeof p.price, "string");
    }

    const appRes = await publicApps.POST(
      post(
        "/api/public/dealer-applications",
        { fullName: "Test Aday", companyName: "Örnek İletişim", phone: "05321112233", email: "aday@ornek.local", city: "İstanbul" },
        { "x-forwarded-for": "10.10.0.1" }
      )
    );
    assert.equal(appRes.status, 201);
    const appId = (await body(appRes)).application.id as string;

    const dealerCookie = await cookie(dealerId);
    const adminCookie = await cookie(await userId("admin@panel.local"));
    assert.equal((await adminApps.GET(get("/api/admin/dealer-applications"))).status, 401);
    assert.equal((await adminApps.GET(get("/api/admin/dealer-applications", dealerCookie))).status, 403);
    const listRes = await adminApps.GET(get("/api/admin/dealer-applications", adminCookie));
    assert.equal(listRes.status, 200);
    assert.ok(((await body(listRes)).applications as Json[]).some((a) => a.id === appId));

    const patchRes = await adminApps.PATCH(
      new Request("http://test.local/api/admin/dealer-applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", cookie: adminCookie },
        body: JSON.stringify({ id: appId, status: "CONTACTED", adminNote: "Telefonla görüşüldü" }),
      })
    );
    assert.equal(patchRes.status, 200);
    assert.equal((await body(patchRes)).application.status, "CONTACTED");
    console.log("[GEÇTİ] 10: public catalog maliyet gizli; bayilik başvurusu ve admin yönetimi çalışıyor");
  }
  process.exit(0);
}

main().catch((e) => {
  console.error("ROTA TESTİ BAŞARISIZ:", e);
  process.exit(1);
});
