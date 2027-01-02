#!/usr/bin/env node
// Paneli yerel PGlite + simülasyon sağlayıcıyla ayağa kaldırır ve akışları HTTP üzerinden dener.
// Kullanım (proje kökünden):
//   node .claude/skills/verify/scripts/verify.mjs          akış denemesi
//   node .claude/skills/verify/scripts/verify.mjs --serve  aynı güvenli sunucu, tarayıcı denemesi için açık kalır
// Çıkış: 0 = bütün kontroller GEÇTİ, 1 = KALDI/ATLANDI ya da temizlik hatası, 2 = güvenli sunucu kurulamadı.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

// .claude/skills/verify/scripts (ya da .agent/...) -> proje kökü
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const PANEL = path.join(ROOT, "panel");
const SERVE = process.argv.includes("--serve");
const SERVE_MAX_MS = 30 * 60_000;
const RUN_MAX_MS = 5 * 60_000;
const DIST_PREFIX = ".next-verify-";
const DIST = `${DIST_PREFIX}${process.pid}`;
const USER_PORT = 3200; // kullanıcının sunucusu: asla seçilmez
const started = Date.now();

// ---------------------------------------------------------------------------
// Kontrol listesi: her ad bir satır basar. Koşulmayan kontrol ATLANDI = başarısız.
// ---------------------------------------------------------------------------
const CHECKS = {
  health: "sağlık: /api/health ok ve db=local",
  noEnv: "güvenlik: Next hiçbir .env dosyası yüklemedi",
  providers: "güvenlik: gerçek sağlayıcı yapılandırılmamış",
  anon: "oturumsuz istek reddedilir (401)",
  badLogin: "hatalı şifreyle giriş reddedilir, çerez verilmez",
  dealerLogin: "bayi girişi",
  packages: "paket listesi dolu, maliyet fiyatı sızmıyor",
  dealerAdmin: "bayi yönetici uçlarına erişemez (403)",
  topup: "yükleme başarılı (simülasyon sağlayıcı)",
  debit: "yükleme sonrası bakiye doğru düşer",
  replay: "aynı idempotency anahtarı ikinci kez düşmez",
  refund: "sağlayıcı reddinde iade: bakiye değişmez, DEBIT+REFUND",
  insufficient: "yetersiz bakiye reddedilir, kayıt oluşmaz",
  depositPending: "bakiye bildirimi PENDING, bakiye değişmez",
  dealerApprove: "bayi kendi bildirimini onaylayamaz (403)",
  approve: "admin onayı: bakiye tutar kadar artar",
  doubleApprove: "ikinci onay reddedilir, bakiye artmaz",
  ledger: "bakiye = hesap ekstresi (toplam ve satır zinciri)",
};
const results = new Map();

function report(key, ok, detail = "") {
  results.set(key, ok);
  console.log(`${ok ? "GEÇTİ" : "KALDI"}  ${CHECKS[key]}${!ok && detail ? `  -> ${detail}` : ""}`);
}
function expect(cond, detail) {
  if (!cond) throw new Error(detail);
}
async function check(key, fn) {
  try {
    await fn();
    report(key, true);
    return true;
  } catch (e) {
    report(key, false, e instanceof Error ? e.message : String(e));
    return false;
  }
}

// ---------------------------------------------------------------------------
// Sunucu: .env okuyamayan, yalnız yerel moddaki bir `next dev`
// ---------------------------------------------------------------------------
let child = null;
let childLog = "";
let childExited = false;
let tmpDir = null;
const snapshots = new Map();

// Next dev bu dosyaları kendiliğinden yeniden yazabiliyor; çalışma ağacı kirlenmesin.
function snapshotFiles() {
  for (const name of ["tsconfig.json", "next-env.d.ts", "AGENTS.md", "CLAUDE.md"]) {
    const file = path.join(PANEL, name);
    snapshots.set(file, fs.existsSync(file) ? fs.readFileSync(file) : null);
  }
}
function restoreFiles() {
  for (const [file, before] of snapshots) {
    if (before === null) fs.rmSync(file, { force: true });
    else if (!fs.existsSync(file) || !fs.readFileSync(file).equals(before)) fs.writeFileSync(file, before);
  }
  snapshots.clear();
}

// Sunucu sürecine (ve alt süreçlerine) yüklenir: adı .env ile başlayan her dosya "yok" görünür.
const ENV_BLOCKER = `
const fs = require("node:fs");
const path = require("node:path");
const hit = (p) => {
  if (typeof p !== "string" && !Buffer.isBuffer(p) && !(p instanceof URL)) return false;
  return /^\\.env($|\\.)/i.test(path.basename(p instanceof URL ? p.pathname : String(p)));
};
const enoent = (p) => Object.assign(new Error("ENOENT (verify: .env engelli): " + p), { code: "ENOENT", errno: -4058, path: String(p) });
for (const [obj, names] of [[fs, ["readFileSync", "statSync", "lstatSync", "openSync", "createReadStream"]], [fs.promises, ["readFile", "stat", "lstat", "open"]]]) {
  for (const n of names) {
    const orig = obj[n];
    obj[n] = function (p, ...rest) {
      if (hit(p)) { if (obj === fs.promises) return Promise.reject(enoent(p)); throw enoent(p); }
      return orig.call(this, p, ...rest);
    };
  }
}
for (const n of ["readFile", "stat", "lstat", "open"]) {
  const orig = fs[n];
  fs[n] = function (p, ...rest) {
    if (hit(p)) return process.nextTick(rest[rest.length - 1], enoent(p));
    return orig.call(this, p, ...rest);
  };
}
const exists = fs.existsSync;
fs.existsSync = (p) => !hit(p) && exists(p);
require("node:module").syncBuiltinESMExports();
`;

function childEnv(blockerPath) {
  const env = { ...process.env };
  const drop = /^(DATABASE_|POSTGRES|PG|NEON|BEST_KONTOR|ASIA_TELECOM|RELOADLY|DEMO_|CRON_|LOCAL_DB|DB_MODE|NODE_ENV|NODE_OPTIONS|DOTENV|__NEXT)/i;
  for (const k of Object.keys(env)) if (drop.test(k)) delete env[k];
  return {
    ...env,
    DATABASE_URL: "", // boş = yerel mod (server/env.ts)
    DB_MODE: "local", // db.ts dotenv'i hiç çağırmaz
    __NEXT_PROCESSED_ENV: "true", // Next .env değerlerini uygulamaz (engelleyiciye ek ikinci kilit)
    BEST_KONTOR_API_URL: "",
    BEST_KONTOR_API_KEY: "",
    ASIA_TELECOM_API_URL: "",
    ASIA_TELECOM_API_KEY: "",
    RELOADLY_CLIENT_ID: "",
    RELOADLY_CLIENT_SECRET: "",
    NEXT_DIST_DIR: DIST,
    NEXT_TELEMETRY_DISABLED: "1",
    NODE_OPTIONS: `--require "${blockerPath.replace(/\\/g, "/")}"`,
  };
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const s = net.createServer();
    s.on("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });

const portOpen = (port) =>
  new Promise((resolve) => {
    const s = net.connect({ port, host: "127.0.0.1" });
    s.once("connect", () => (s.destroy(), resolve(true)));
    s.once("error", () => resolve(false));
  });

function pidAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === "EPERM";
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const removeDir = (dir) => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });

let cleaned = false;
let cleanupOk = true;
let port = 0;
// Eşzamanlı: çıkış olaylarından da çağrılır. Yalnız kendi başlattığımız PID ağacı kapatılır.
function cleanup() {
  if (cleaned) return;
  cleaned = true;
  const step = (name, fn) => {
    try {
      fn();
    } catch (e) {
      cleanupOk = false;
      console.log(`UYARI  temizlik (${name}): ${e.message}`);
    }
  };
  if (child?.pid && !childExited) {
    step("süreç", () => {
      if (process.platform === "win32") {
        const r = spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { encoding: "utf8" });
        if (r.status !== 0 && pidAlive(child.pid)) throw new Error(`taskkill başarısız (PID ${child.pid})`);
      } else process.kill(-child.pid, "SIGKILL");
    });
  }
  step("dosyaları geri yükle", restoreFiles);
  step(DIST, () => removeDir(path.join(PANEL, DIST)));
  if (tmpDir) step("geçici klasör", () => removeDir(tmpDir));
}
process.on("exit", cleanup);
for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"]) process.on(sig, () => (cleanup(), process.exit(130)));
for (const ev of ["uncaughtException", "unhandledRejection"])
  process.on(ev, (e) => {
    console.log(`KALDI  beklenmeyen script hatası: ${e?.stack ?? e}`);
    cleanup();
    process.exit(1);
  });

class Abort extends Error {}

async function startServer() {
  const nextBin = path.join(PANEL, "node_modules", "next", "dist", "bin", "next");
  for (const need of [nextBin, path.join(ROOT, "neon-topup-test", "node_modules")]) {
    if (!fs.existsSync(need)) throw new Abort(`bağımlılık yok: ${need} (panel ve neon-topup-test içinde npm ci)`);
  }
  // Aynı çalışma kopyasında tek verify: ikisi birden tsconfig.json'u yedekleyip geri yüklerse dosya kirli kalır.
  // Yarıda kesilmiş koşulardan kalan (sahibi ölmüş) derleme klasörleri de burada silinir.
  fs.mkdirSync(path.join(PANEL, DIST), { recursive: true });
  for (const d of fs.readdirSync(PANEL)) {
    if (!d.startsWith(DIST_PREFIX) || d === DIST) continue;
    const pid = Number(d.slice(DIST_PREFIX.length));
    if (pid && pidAlive(pid)) throw new Abort(`başka bir verify koşuyor (PID ${pid}, panel/${d}); bitmesini bekleyin`);
    removeDir(path.join(PANEL, d));
  }
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "panel-verify-"));
  const blocker = path.join(tmpDir, "env-engelle.cjs");
  fs.writeFileSync(blocker, ENV_BLOCKER);
  snapshotFiles();
  do port = await freePort();
  while (port === USER_PORT);

  child = spawn(process.execPath, [nextBin, "dev", "-p", String(port), "-H", "127.0.0.1"], {
    cwd: PANEL,
    env: childEnv(blocker),
    stdio: ["ignore", "pipe", "pipe"],
    detached: process.platform !== "win32",
  });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (d) => (childLog = (childLog + d).slice(-20_000)));
  child.on("exit", () => (childExited = true));
  child.on("error", (e) => ((childExited = true), (childLog += `\n${e.message}`)));

  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 120_000;
  let health = null;
  let last = "";
  while (Date.now() < deadline) {
    if (childExited) throw new Abort("sunucu açılmadan kapandı");
    try {
      const r = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(30_000), redirect: "manual" });
      const body = await r.json().catch(() => null);
      last = `${r.status} ${JSON.stringify(body)}`;
      if (r.status === 200) {
        health = body;
        break;
      }
    } catch (e) {
      last = e.message;
    }
    await sleep(500);
  }
  return { base, health, last };
}

// ---------------------------------------------------------------------------
// HTTP yardımcıları
// ---------------------------------------------------------------------------
let BASE = "";
async function http(method, url, { cookie, body, headers = {} } = {}) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    redirect: "manual",
    signal: AbortSignal.timeout(90_000),
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(body ? { "content-type": "application/json" } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json, setCookie: res.headers.get("set-cookie") };
}
const show = (r) => `HTTP ${r.status} ${JSON.stringify(r.body)?.slice(0, 200)}`;

async function login(email, password) {
  const r = await http("POST", "/api/auth/login", { body: { email, password } });
  expect(r.status === 200 && r.setCookie, show(r));
  return { cookie: r.setCookie.split(";")[0], user: r.body.user };
}

const cents = (v) => {
  const n = Math.round(Number(v) * 100);
  expect(v !== null && v !== undefined && Number.isFinite(n), `sayı değil: ${v}`);
  return n;
};
async function balanceOf(cookie) {
  const r = await http("GET", "/api/dashboard", { cookie });
  expect(r.status === 200, `bakiye okunamadı: ${show(r)}`);
  return cents(r.body.balance);
}
async function statementOf(cookie) {
  const r = await http("GET", "/api/wallet/statement?limit=1000", { cookie });
  expect(r.status === 200, `ekstre okunamadı: ${show(r)}`);
  expect(r.body.totals.total_entries === r.body.entries.length, "ekstre tek sayfaya sığmadı");
  return r.body;
}
function assertLedger(st, balance) {
  const t = st.totals;
  const sum = cents(t.credit) - cents(t.debit) + cents(t.refund);
  expect(sum === balance, `CREDIT-DEBIT+REFUND=${sum / 100}, bakiye=${balance / 100}`);
  let running = 0;
  for (const e of st.entries) {
    expect(["CREDIT", "DEBIT", "REFUND"].includes(e.entry_type), `bilinmeyen kayıt türü ${e.entry_type}`);
    running += (e.entry_type === "DEBIT" ? -1 : 1) * cents(e.amount);
    expect(running === cents(e.balance_after), `satır zinciri kopuk: ${e.entry_type} ${e.amount}, balance_after=${e.balance_after}, beklenen=${running / 100}`);
  }
  expect(running === balance, `son satır ${running / 100}, bakiye ${balance / 100}`);
}

// Demo şifreleri tek kaynaktan: panel/src/server/seed.ts (DEMO_* ortam değişkenleri sunucuya verilmez).
function demoAccounts() {
  const src = fs.readFileSync(path.join(PANEL, "src", "server", "seed.ts"), "utf8");
  const pick = (re) => {
    const m = src.match(re);
    if (!m) throw new Abort("seed.ts içinde demo hesap bilgisi bulunamadı (biçim değişmiş)");
    return m[1];
  };
  return {
    dealer: [pick(/DEALER_EMAIL = "([^"]+)"/), pick(/DEMO_DEALER_PASSWORD \|\| "([^"]+)"/)],
    admin: [pick(/ADMIN_EMAIL = "([^"]+)"/), pick(/DEMO_ADMIN_PASSWORD \|\| "([^"]+)"/)],
  };
}

// ---------------------------------------------------------------------------
// Akışlar
// ---------------------------------------------------------------------------
async function flows(accounts) {
  let dealer;
  let admin;
  const run = crypto.randomUUID().slice(0, 8);

  // Bağımsız kontroller paralel
  await Promise.all([
    check("anon", async () => {
      const rs = await Promise.all(["/api/auth/me", "/api/dashboard", "/api/admin/deposits"].map((u) => http("GET", u)));
      for (const r of rs) expect(r.status === 401, show(r));
    }),
    check("badLogin", async () => {
      const r = await http("POST", "/api/auth/login", { body: { email: accounts.dealer[0], password: `yanlis-${run}` } });
      expect(r.status === 401 && r.body?.error?.code === "INVALID_CREDENTIALS" && !r.setCookie, show(r));
    }),
  ]);
  await check("dealerLogin", async () => {
    dealer = await login(...accounts.dealer);
    expect(dealer.user.role === "DEALER", `rol ${dealer.user.role}`);
    const me = await http("GET", "/api/auth/me", { cookie: dealer.cookie });
    expect(me.status === 200 && me.body.user.email === accounts.dealer[0], show(me));
  });
  if (!dealer) return;

  // Para akışlarından ÖNCE: sağlayıcı kanıtı
  const providersOk = await check("providers", async () => {
    admin = await login(...accounts.admin);
    const r = await http("GET", "/api/admin/providers", { cookie: admin.cookie });
    expect(r.status === 200 && r.body.providers.length > 0, show(r));
    const on = r.body.providers.filter((p) => p.configured !== false).map((p) => p.code);
    expect(on.length === 0, `yapılandırılmış sağlayıcı: ${on.join(", ")}`);
  });
  if (!providersOk) return;

  let pkg;
  await Promise.all([
    check("packages", async () => {
      const r = await http("GET", "/api/packages?type=domestic", { cookie: dealer.cookie });
      expect(r.status === 200 && r.body.packages.length > 0, show(r));
      expect(r.body.packages.every((p) => p.countryCode === "TR"), "yurt içi listede TR dışı paket");
      expect(!/cost/i.test(JSON.stringify(r.body)), "yanıtta maliyet alanı var");
      pkg = r.body.packages.find((p) => p.category === "TOPUP") ?? r.body.packages[0];
    }),
    check("dealerAdmin", async () => {
      const urls = ["/api/admin/deposits", "/api/admin/users", "/api/admin/providers", "/api/admin/accounting", "/api/admin/audit"];
      const rs = await Promise.all(urls.map((u) => http("GET", u, { cookie: dealer.cookie })));
      rs.forEach((r, i) => expect(r.status === 403, `${urls[i]}: ${show(r)}`));
    }),
  ]);
  if (!pkg) return;

  // Para akışları sıralı
  const price = cents(pkg.price);
  const phone = "05321112233";
  const key = `verify-${run}-topup`;
  const topupBody = { packageId: pkg.id, phone, idempotencyKey: key };
  let before;
  let txId;
  await check("topup", async () => {
    before = await balanceOf(dealer.cookie);
    expect(before >= price * 2, `demo bakiye yetersiz: ${before / 100}`);
    const r = await http("POST", "/api/topup", { cookie: dealer.cookie, body: topupBody });
    const t = r.body?.transaction;
    expect(r.status === 200 && r.body.duplicate === false && t?.status === "SUCCESS", show(r));
    expect(/^REF-\d{6}$/.test(t.provider_ref), `simülasyon referansı değil: ${t.provider_ref}`);
    expect(cents(t.amount) === price, `tutar ${t.amount}, paket ${pkg.price}`);
    txId = t.id;
  });
  if (!txId) return;
  await check("debit", async () => {
    const now = await balanceOf(dealer.cookie);
    expect(now === before - price, `önce ${before / 100}, fiyat ${price / 100}, sonra ${now / 100}`);
  });
  await check("replay", async () => {
    const at = await balanceOf(dealer.cookie);
    const r = await http("POST", "/api/topup", { cookie: dealer.cookie, body: topupBody });
    expect(r.status === 200 && r.body.duplicate === true && r.body.transaction.id === txId, show(r));
    const now = await balanceOf(dealer.cookie);
    expect(now === at, `bakiye ${at / 100} -> ${now / 100}`);
    const rows = (await statementOf(dealer.cookie)).entries.filter((e) => e.transaction_id === txId);
    expect(rows.length === 1 && rows[0].entry_type === "DEBIT", `ekstrede ${rows.length} kayıt`);
  });
  await check("refund", async () => {
    const at = await balanceOf(dealer.cookie);
    const r = await http("POST", "/api/topup", {
      cookie: dealer.cookie,
      headers: { "x-demo-mode": "FORCE_FAIL" },
      body: { ...topupBody, idempotencyKey: `verify-${run}-fail` },
    });
    expect(r.status === 200 && r.body.transaction?.status === "FAILED", show(r));
    const now = await balanceOf(dealer.cookie);
    expect(now === at, `bakiye ${at / 100} -> ${now / 100}`);
    const types = (await statementOf(dealer.cookie)).entries
      .filter((e) => e.transaction_id === r.body.transaction.id)
      .map((e) => e.entry_type)
      .sort()
      .join("+");
    expect(types === "DEBIT+REFUND", `ekstre: ${types}`);
  });
  await check("insufficient", async () => {
    // Bakiyesi 0 olan yeni bayi (yalnız bellek DB'de yaşar)
    const email = `verify-${run}@panel.local`;
    const password = crypto.randomBytes(12).toString("base64url");
    const c = await http("POST", "/api/admin/users", {
      cookie: admin.cookie,
      body: { email, fullName: "Verify Boş Bayi", password, mustChangePassword: false },
    });
    expect(c.status === 201, show(c));
    const poor = await login(email, password);
    const r = await http("POST", "/api/topup", { cookie: poor.cookie, body: { ...topupBody, idempotencyKey: `verify-${run}-poor` } });
    expect(r.status === 402 && r.body?.error?.code === "INSUFFICIENT_BALANCE", show(r));
    const bal = await balanceOf(poor.cookie);
    const st = await statementOf(poor.cookie);
    expect(bal === 0 && st.entries.length === 0, `bakiye ${bal / 100}, ekstre ${st.entries.length} kayıt`);
    const tx = await http("GET", "/api/transactions", { cookie: poor.cookie });
    expect(tx.status === 200 && tx.body.transactions?.length === 0, `işlem listesi: ${show(tx)}`);
  });

  const amount = "250.50";
  let depositId;
  let atDeposit;
  await check("depositPending", async () => {
    atDeposit = await balanceOf(dealer.cookie);
    const r = await http("POST", "/api/wallet/deposit", {
      cookie: dealer.cookie,
      body: { amount, bankReference: `VERIFY-${run}`, idempotencyKey: `verify-${run}-dep` },
    });
    expect(r.status === 200 && r.body.request?.status === "PENDING", show(r));
    const now = await balanceOf(dealer.cookie);
    expect(now === atDeposit, `bakiye onaysız değişti: ${atDeposit / 100} -> ${now / 100}`);
    depositId = r.body.request.id;
  });
  if (depositId) {
    const url = `/api/admin/deposits/${depositId}/approve`;
    await check("dealerApprove", async () => {
      const r = await http("POST", url, { cookie: dealer.cookie });
      expect(r.status === 403, show(r));
      expect((await balanceOf(dealer.cookie)) === atDeposit, "bakiye değişti");
    });
    await check("approve", async () => {
      const r = await http("POST", url, { cookie: admin.cookie });
      expect(r.status === 200 && r.body.request?.status === "APPROVED", show(r));
      const now = await balanceOf(dealer.cookie);
      expect(now === atDeposit + cents(amount), `önce ${atDeposit / 100}, tutar ${amount}, sonra ${now / 100}`);
    });
    await check("doubleApprove", async () => {
      const at = await balanceOf(dealer.cookie);
      const r = await http("POST", url, { cookie: admin.cookie });
      expect(r.status === 409 && r.body?.error?.code === "DEPOSIT_REQUEST_NOT_PENDING", show(r));
      const now = await balanceOf(dealer.cookie);
      expect(now === at, `bakiye ${at / 100} -> ${now / 100}`);
    });
  }
  await check("ledger", async () => {
    assertLedger(await statementOf(dealer.cookie), await balanceOf(dealer.cookie));
  });
}

// ---------------------------------------------------------------------------
async function main() {
  const limit = setTimeout(() => {
    console.log("KALDI  süre sınırı aşıldı");
    cleanup();
    process.exit(1);
  }, SERVE ? SERVE_MAX_MS + RUN_MAX_MS : RUN_MAX_MS);

  const accounts = demoAccounts();
  const { base, health, last } = await startServer();
  BASE = base;
  console.log(`sunucu PID ${child.pid}, ${base}, derleme ${DIST}`);

  // Kanıt yoksa tek bir yazma isteği bile yapılmaz.
  const local = await check("health", async () => {
    expect(health?.ok === true && health.db === "local", `yerel DB kanıtlanamadı: ${last}`);
    expect(!childExited, "yanıt veren süreç bizim sunucumuz değil");
  });
  const noEnv = await check("noEnv", async () => {
    expect(!/Environments:\s*\S*\.env|Reload env:/i.test(childLog), "sunucu günlüğünde .env yükleme satırı var");
  });
  if (!local || !noEnv) throw new Abort("güvenli yerel sunucu kanıtlanamadı; yazma isteği yapılmadı");

  if (SERVE) {
    const stop = path.join(tmpDir, "dur");
    console.log(`\nAÇIK   http://localhost:${port}  (yerel bellek DB; giriş bilgileri giriş sayfasındaki dev kutusunda)`);
    console.log(`Kapatmak için şu dosyayı oluştur: ${stop.replace(/\\/g, "/")}`);
    const end = Date.now() + SERVE_MAX_MS;
    while (!fs.existsSync(stop) && !childExited && Date.now() < end) await sleep(500);
    if (childExited) throw new Abort("sunucu kendiliğinden kapandı");
  } else {
    await flows(accounts);
  }
  clearTimeout(limit);
}

let exitCode = 0;
try {
  await main();
} catch (e) {
  exitCode = e instanceof Abort ? 2 : 1;
  console.log(`KALDI  ${e instanceof Abort ? e.message : (e?.stack ?? e)}`);
}

const skipped = SERVE ? [] : Object.keys(CHECKS).filter((k) => !results.has(k));
for (const k of skipped) console.log(`ATLANDI  ${CHECKS[k]}`);
const failed = [...results.values()].filter((v) => !v).length;
if (!exitCode && (failed || skipped.length)) exitCode = 1;
if (exitCode) console.log(`\n--- sunucu günlüğü (son satırlar) ---\n${childLog.split(/\r?\n/).slice(-25).join("\n")}`);

const usedPort = port;
cleanup();
if (usedPort) {
  let open = true;
  for (let i = 0; i < 20 && (open = await portOpen(usedPort)); i++) await sleep(250);
  if (open) {
    cleanupOk = false;
    console.log(`UYARI  port ${usedPort} hâlâ açık (PID ${child?.pid})`);
  }
}
if (!cleanupOk && !exitCode) exitCode = 1;
const passed = [...results.values()].filter(Boolean).length;
console.log(
  `\nSONUÇ: ${passed} GEÇTİ, ${failed} KALDI, ${skipped.length} ATLANDI; temizlik ${cleanupOk ? "tamam" : "HATALI"}; ` +
    `${((Date.now() - started) / 1000).toFixed(0)} sn; çıkış ${exitCode}`
);
process.exit(exitCode);
