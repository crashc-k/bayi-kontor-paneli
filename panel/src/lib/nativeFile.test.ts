import assert from "node:assert/strict";
import { createNativeFile, dispositionFileName, ownApiUrl, safeFileName, type NativeDeps } from "./nativeFile";
import { handleDownloadClick, printPage } from "./nativeActions";

const ORIGIN = "https://panel.example";

function fake(over: Partial<NativeDeps> = {}) {
  const calls = { fetch: 0, write: [] as { name: string; data: string }[], share: 0, clear: 0, print: 0 };
  const deps: NativeDeps = {
    origin: () => ORIGIN,
    fetch: async () => {
      calls.fetch++;
      return new Response("\uFEFFad,şehir\r\nİğne,Muş\r\n", {
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="islemler.csv"' },
      });
    },
    hasPlugin: () => true,
    writeTemp: async (name, data) => {
      calls.write.push({ name, data });
      return `file:///cache/paylasim/${name}`;
    },
    clearTemp: async () => void calls.clear++,
    share: async () => void calls.share++,
    print: async () => {
      calls.print++;
      return { status: "sent" };
    },
    ...over,
  };
  return { calls, native: createNativeFile(deps) };
}

async function main() {
  // Dosya adı temizleme
  assert.equal(safeFileName("../../etc/passwd", "csv"), "passwd.csv");
  assert.equal(safeFileName("..\\..\\x.csv", "csv"), "x.csv");
  assert.equal(safeFileName("..", "pdf"), "dosya.pdf");
  assert.equal(safeFileName(".gizli\u0000\u202E<>:\"|?*#%", "json"), "gizli.json");
  assert.equal(safeFileName("cüzdan-İğ şö.CSV", "csv"), "cüzdan-İğ şö.csv");
  assert.equal(safeFileName("zararli.apk", "pdf"), "zararli.apk.pdf");
  assert.equal(safeFileName("a".repeat(300), "csv").length, 84);
  assert.equal(dispositionFileName("attachment; filename*=UTF-8''%C5%9F.csv"), "ş.csv");
  assert.equal(dispositionFileName("attachment; filename=a.json"), "a.json");
  assert.equal(dispositionFileName(null), null);

  // Yalnız kendi sunucumuz
  assert.equal(ownApiUrl("/api/transactions?format=csv", ORIGIN), `${ORIGIN}/api/transactions?format=csv`);
  for (const bad of ["https://evil.example/api/x", "//evil.example/api/x", "data:text/csv,1", "javascript:alert(1)", "/login", "/api/../login"])
    assert.equal(ownApiUrl(bad, ORIGIN), null, bad);

  // İndirme: BOM ve Türkçe karakterler bayt bayt korunur
  {
    const { calls, native } = fake();
    assert.deepEqual(await native.download("/api/transactions?format=csv", "x.csv"), { kind: "shared" });
    assert.equal(calls.write[0].name, "islemler.csv");
    assert.deepEqual(Buffer.from(calls.write[0].data, "base64"), Buffer.from("\uFEFFad,şehir\r\nİğne,Muş\r\n", "utf8"));
    assert.equal(calls.share, 1);
  }
  // Hata cevabı dosya gibi kaydedilmez
  for (const [status, error] of [[401, "auth"], [403, "forbidden"], [500, "server"], [404, "server"]] as const) {
    const { calls, native } = fake({ fetch: async () => new Response('{"error":{}}', { status, headers: { "Content-Type": "application/json" } }) });
    assert.deepEqual(await native.download("/api/x", "x"), { kind: "error", error });
    assert.equal(calls.write.length + calls.share, 0);
  }
  {
    const { calls, native } = fake({ fetch: async () => new Response("<html>", { headers: { "Content-Type": "text/html" } }) });
    assert.deepEqual(await native.download("/api/x", "x"), { kind: "error", error: "file" });
    assert.equal(calls.write.length, 0);
    const offline = fake({ fetch: async () => Promise.reject(new TypeError("offline")) });
    assert.deepEqual(await offline.native.download("/api/x", "x"), { kind: "error", error: "network" });
    const foreign = fake();
    assert.deepEqual(await foreign.native.download("https://evil.example/api/x", "x"), { kind: "error", error: "source" });
    assert.equal(foreign.calls.fetch, 0);
  }
  // Eklenti yok (eski APK)
  {
    const { calls, native } = fake({ hasPlugin: () => false });
    assert.deepEqual(await native.download("/api/x", "x"), { kind: "error", error: "update" });
    assert.deepEqual(await native.print("Belge"), { kind: "error", error: "update" });
    assert.equal(calls.fetch + calls.print, 0);
  }
  // İptal ve paylaşım hatası geçici dosyayı siler
  for (const [message, outcome] of [["Share canceled", { kind: "cancelled" }], ["boom", { kind: "error", error: "share" }]] as const) {
    const { calls, native } = fake({ share: async () => Promise.reject(new Error(message)) });
    assert.deepEqual(await native.download("/api/x", "x"), outcome);
    assert.equal(calls.clear, 1);
  }
  // Çift dokunma ikinci ekran açmaz; kilit sonra açılır
  {
    const { calls, native } = fake();
    const [a, b] = await Promise.all([native.download("/api/x", "x"), native.download("/api/x", "x")]);
    assert.deepEqual([a.kind, b.kind], ["shared", "busy"]);
    assert.equal(calls.share, 1);
    assert.equal((await native.download("/api/x", "x")).kind, "shared");
    const [c, d] = await Promise.all([native.print("a"), native.print("a")]);
    assert.deepEqual([c.kind, d.kind], ["printSent", "busy"]);
    assert.equal(calls.print, 1);
  }
  assert.equal((await fake({ print: async () => ({ status: "cancelled" }) }).native.print("a")).kind, "cancelled");
  assert.equal((await fake({ print: async () => ({ status: "unknown" }) }).native.print("a")).kind, "printClosed");
  assert.deepEqual(await fake({ print: async () => Promise.reject(new Error("x")) }).native.print("a"), { kind: "error", error: "print" });

  // Tarayıcı / PWA: bağlantı engellenmez, window.print ve afterprint eskisi gibi
  {
    let prevented = false;
    let printed = 0;
    let cleaned = 0;
    const events = new EventTarget();
    Object.assign(globalThis, {
      window: Object.assign(events, { print: () => void (printed++, events.dispatchEvent(new Event("afterprint"))) }),
    });
    handleDownloadClick({ preventDefault: () => (prevented = true) }, "/api/x", "x");
    printPage("a", () => cleaned++);
    events.dispatchEvent(new Event("afterprint"));
    assert.deepEqual([prevented, printed, cleaned], [false, 1, 1]);
  }

  console.log("nativeFile testleri geçti");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
