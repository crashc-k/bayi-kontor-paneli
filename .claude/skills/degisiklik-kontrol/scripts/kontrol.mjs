#!/usr/bin/env node
// degisiklik-kontrol: mekanik kısım. Kodu değiştirmez, commit/etiket atmaz.
// Kullanım: node .claude/skills/degisiklik-kontrol/scripts/kontrol.mjs [--hizli] [--panel-build]
//  --hizli       yalnız typecheck (test:local, lint, build atlanır)
//  --panel-build panel için uzun `npm run build` da koşulur (varsayılan: atlanır)
//  --tum         klasör değişmese de iki klasörün kontrollerini koş
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const args = new Set(process.argv.slice(2));
const HIZLI = args.has("--hizli");
const PANEL_BUILD = args.has("--panel-build");
const TUM = args.has("--tum");

const sh = (cmd, o = {}) => spawnSync(cmd, { shell: true, encoding: "utf8", maxBuffer: 64e6, ...o });
const git = (a, env) => {
  const r = spawnSync("git", a, { encoding: "utf8", maxBuffer: 64e6, env: { ...process.env, ...env } });
  return (r.stdout || "").trim();
};

const kok = git(["rev-parse", "--show-toplevel"]);
if (!kok) { console.error("Git deposu bulunamadı."); process.exit(2); }
process.chdir(kok);

// 1) Son checkpoint
let etiket = git(["describe", "--tags", "--abbrev=0", "--match", "cp-*"]);
const baz = etiket || "HEAD";
const bazKisa = git(["rev-parse", "--short", baz + "^{commit}"]);

// Ağaç kodu: geçici indeks ile (izlenen + izlenmeyen, .gitignore uygulanır); gerçek indeksi değiştirmez
function agacKodu() {
  const d = mkdtempSync(join(tmpdir(), "kontrol-"));
  const env = { GIT_INDEX_FILE: join(d, "idx") };
  git(["read-tree", "HEAD"], env);
  git(["add", "-A"], env);
  const t = git(["rev-parse", "--short", git(["write-tree"], env) + "^{tree}"]);
  rmSync(d, { recursive: true, force: true });
  return t;
}
const agac = agacKodu();

const lines = (s) => s.split(/\r?\n/).filter(Boolean);
const durum = git(["status", "--short"]);
const istat = git(["diff", "--stat", baz]);
const izlenmeyen = lines(git(["ls-files", "-o", "--exclude-standard"]));
const degisen = new Map(); // dosya -> durum
for (const l of lines(git(["diff", "--name-status", baz]))) {
  const [s, ...p] = l.split("\t"); degisen.set(p[p.length - 1], s);
}
for (const f of izlenmeyen) degisen.set(f, "?");

// 2) Sınıflama
const R3 = /(topupService|recovery|features|setup\.|deposit|ledger|wallet|balance|bakiye|lock|kilit|\.env|schema|migration)/i;
const R1 = /\.(md|css|scss|svg|png|jpe?g|ico|txt|json)$|public\/|DESIGN/i;
const sinif = (f) => (/\.env/i.test(f) || R3.test(f) ? "R3" : R1.test(f) && !/package(-lock)?\.json$|tsconfig/.test(f) ? "R1" : "R2");
const KOK_ONCELIK = { R3: 0, R2: 1, R1: 2 };

// Gizli desen taraması: yalnız izlenen/izlenmeyen-ama-ignore-edilmeyen kaynak dosyalar, .env* HARİÇ (içerik okunmaz)
const DESENLER = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "özel anahtar"],
  [/postgres(ql)?:\/\/[^\s:'"]+:[^\s@'"]+@/i, "bağlantı dizesi (parola ile)"],
  [/\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{16,}/, "API anahtarı"],
  [/\bAKIA[0-9A-Z]{16}\b/, "AWS anahtarı"],
  [/\bghp_[A-Za-z0-9]{30,}/, "GitHub token"],
  [/\b(api[_-]?key|secret|token|password|passwd)\b\s*[:=]\s*["'][A-Za-z0-9_\-\/+=]{16,}["']/i, "sabit gizli değer"],
];
const KAYNAK = /\.(ts|tsx|js|mjs|cjs|jsx|json|sql|yml|yaml|toml|sh|ps1)$/i;
const bayrak = [];
const tumDosya = new Set([...lines(git(["ls-files"])), ...izlenmeyen]);
for (const f of tumDosya) {
  const ad = f.split("/").pop();
  if (/^\.env/.test(ad) && ad !== ".env.example") {
    if (lines(git(["ls-files", "--", f])).length) bayrak.push(`${f}: .env dosyası GİT'TE İZLENİYOR (içerik okunmadı)`);
    continue;
  }
  if (!degisen.has(f) || !KAYNAK.test(f) || /package-lock\.json$/.test(f) || /\.claude\/skills\//.test(f)) continue;
  if (!existsSync(f)) continue;
  const ic = readFileSync(f, "utf8").split(/\r?\n/);
  ic.forEach((s, i) => { for (const [re, ne] of DESENLER) if (re.test(s)) bayrak.push(`${f}:${i + 1}: ${ne}`); });
}

// 3) Kontroller (aynı ağaç + aynı komut ikinci kez koşmaz)
const onbellekYol = join(git(["rev-parse", "--absolute-git-dir"]), "kontrol-onbellek.json");
let onbellek = {};
try { onbellek = JSON.parse(readFileSync(onbellekYol, "utf8")); } catch {}
const dokunuldu = (kl) => TUM || [...degisen.keys()].some((f) => f.startsWith(kl + "/"));
const plan = [];
const ekle = (dir, cmd) => plan.push({ dir, cmd });
if (dokunuldu("neon-topup-test")) { ekle("neon-topup-test", "npm run typecheck"); if (!HIZLI) ekle("neon-topup-test", "npm run test:local"); }
if (dokunuldu("panel")) {
  ekle("panel", "npm run typecheck");
  if (!HIZLI) ekle("panel", "npm run lint");
  if (!HIZLI && PANEL_BUILD) ekle("panel", "npm run build");
}
const sonuc = [];
for (const p of plan) {
  const anahtar = `${p.dir}|${p.cmd}`;
  if (onbellek[anahtar]?.agac === agac) {
    sonuc.push({ ...p, agac, durum: `ATLANDI (aynı ağaçta zaten koşuldu: ${onbellek[anahtar].durum})` }); continue;
  }
  const t0 = Date.now();
  const r = sh(p.cmd, { cwd: join(kok, p.dir), timeout: 600000 });
  const cikis = r.status ?? -1;
  const ozet = lines((r.stdout || "") + "\n" + (r.stderr || "")).slice(-12).join("\n");
  const d = cikis === 0 ? "GEÇTİ" : `KALDI (çıkış ${cikis})`;
  sonuc.push({ ...p, agac, durum: d, ozet, sn: Math.round((Date.now() - t0) / 1000) });
  onbellek[anahtar] = { agac, durum: d };
}
try { writeFileSync(onbellekYol, JSON.stringify(onbellek)); } catch {}
if (!plan.length) sonuc.push({ dir: ".", cmd: "(değişen kod klasörü yok)", agac, durum: "KOŞULMADI" });

// 5) Rapor
const sirali = [...degisen.entries()].map(([f, s]) => [f, s, sinif(f)]).sort((a, b) => KOK_ONCELIK[a[2]] - KOK_ONCELIK[b[2]] || a[0].localeCompare(b[0]));
const say = (r) => sirali.filter((x) => x[2] === r).length;
const kalan = sonuc.filter((s) => s.durum.startsWith("KALDI")).length;
const md = [];
md.push("# KONTROL RAPORU", "", `Üretildi: ${new Date().toISOString()} | Baz: ${etiket || "(checkpoint yok, HEAD)"} (${bazKisa}) | Ağaç: ${agac} | Mod: ${HIZLI ? "hızlı" : "tam"}${PANEL_BUILD ? " +panel-build" : ""}`, "");
md.push("## Özet", "");
md.push(`- Değişen dosya: ${sirali.length} (R3: ${say("R3")}, R2: ${say("R2")}, R1: ${say("R1")}); izlenmeyen: ${izlenmeyen.length}.`);
md.push(`- Kontroller: ${sonuc.length} komut, ${kalan} kaldı.`);
md.push(`- Gizli bilgi kırmızı bayrağı: ${bayrak.length ? bayrak.length + " ADET (aşağıya bak)" : "yok"}.`);
md.push("- Ajan yorumu: AJAN DOLDURACAK", "");
md.push("## Değişen dosyalar ve risk sınıfı", "", "| Risk | Durum | Dosya |", "|---|---|---|");
for (const [f, s, r] of sirali) md.push(`| ${r} | ${s} | ${f} |`);
if (!sirali.length) md.push("| - | - | (değişiklik yok) |");
md.push("", "```", istat || "(diff --stat boş)", "```", "", "git status --short:", "```", durum || "(temiz)", "```", "");
md.push("## Test sonuçları", "", "| Klasör | Komut | Ağaç | Sonuç |", "|---|---|---|---|");
for (const s of sonuc) md.push(`| ${s.dir} | \`${s.cmd}\` | ${s.agac} | ${s.durum}${s.sn != null ? ` (${s.sn} sn)` : ""} |`);
for (const s of sonuc.filter((x) => x.durum.startsWith("KALDI"))) md.push("", `Çıktı sonu: ${s.dir} \`${s.cmd}\``, "```", s.ozet, "```");
md.push("", "## Bulgular", "", "Mekanik (gizli bilgi taraması):");
md.push(...(bayrak.length ? bayrak.map((b) => `- KIRMIZI: ${b}`) : ["- Gizli desen bulunmadı."]));
md.push("", "Ajan bulguları (ciddiyet sırasıyla, dosya:satır; dört komşu + para değişmezleri): AJAN DOLDURACAK", "");
const sonrakiNo = (Math.max(0, ...lines(git(["tag", "--list", "cp-*"])).map((t) => +(t.match(/^cp-(\d+)/) || [0, 0])[1])) + 1);
md.push("## ÖNERİLER", "", "Sıralı, kimin yapacağı ile: AJAN DOLDURACAK", "", "Checkpoint önerisi (yalnızca testler yeşil ve bulgu yoksa; şef çalıştırır):", "```",
  `git add -A && git -c user.name="..." -c user.email="..." commit -m "Checkpoint ${sonrakiNo}: ..."`,
  `git -c user.name="..." -c user.email="..." tag -a cp-${sonrakiNo}-kisa-ad -m "..."`,
  `# geri alma: git checkout ${etiket || "<etiket>"} -- .`, "```", "",
  "## ACIK-ISLER.md'ye eklenecekler", "", "AJAN DOLDURACAK", "");
writeFileSync(join(kok, "KONTROL-RAPORU.md"), md.join("\n"));

// .gitignore'a ekle (yoksa)
const gi = join(kok, ".gitignore");
const giIc = existsSync(gi) ? readFileSync(gi, "utf8") : "";
if (!/^KONTROL-RAPORU\.md$/m.test(giIc)) writeFileSync(gi, giIc.replace(/\s*$/, "\n") + "KONTROL-RAPORU.md\n");

console.log(`KONTROL-RAPORU.md yazıldı | baz ${etiket || "HEAD"} | ağaç ${agac} | ${sirali.length} dosya | ${sonuc.map((s) => s.cmd + ": " + s.durum.split(" ")[0]).join("; ")} | bayrak ${bayrak.length}`);
process.exit(kalan || bayrak.length ? 1 : 0);
