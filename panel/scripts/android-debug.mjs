// Debug APK üretir: cap sync + gradlew assembleDebug.
// JAVA_HOME / ANDROID_HOME tanımlı değilse bilinen Windows konumlarına bakar; kalıcı ayar değiştirmez.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const panel = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const win = process.platform === "win32";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function findJdk() {
  if (process.env.JAVA_HOME) return process.env.JAVA_HOME;
  const root = path.join(process.env.ProgramFiles ?? "C:\\Program Files", "Java");
  if (!win || !existsSync(root)) return undefined;
  const found = readdirSync(root).filter((n) => /^jdk-21(\.|$)/.test(n)).sort().pop();
  return found && path.join(root, found);
}

function findSdk() {
  return [
    process.env.ANDROID_HOME,
    path.join(homedir(), "Android", "Sdk"),
    process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Android", "Sdk"),
  ].find((dir) => dir && existsSync(path.join(dir, "platforms")));
}

function run(command, args, cwd, env) {
  const r = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (r.error) fail(r.error.message);
  if (r.status !== 0) process.exit(r.status ?? 1);
}

const javaHome = findJdk();
const sdk = findSdk();
if (!javaHome) fail("JDK 21 bulunamadı. JAVA_HOME değişkenini bu komut için verin (bkz. ANDROID-APK-REHBERI.md).");
if (!sdk) fail("Android SDK bulunamadı. ANDROID_HOME değişkenini bu komut için verin (bkz. ANDROID-APK-REHBERI.md).");
const env = { ...process.env, JAVA_HOME: javaHome, ANDROID_HOME: sdk };

run(process.execPath, [path.join(panel, "node_modules", "@capacitor", "cli", "bin", "capacitor"), "sync", "android"], panel, env);
const androidDir = path.join(panel, "android");
// .bat dosyası cmd üzerinden çalışır; ad göreli verildiği için yoldaki boşluk sorun çıkarmaz.
if (win) run(process.env.ComSpec ?? "cmd.exe", ["/d", "/c", ".\\gradlew.bat", "assembleDebug"], androidDir, env);
else run("./gradlew", ["assembleDebug"], androidDir, env);
console.log("APK: " + path.join(androidDir, "app", "build", "outputs", "apk", "debug", "app-debug.apk"));
