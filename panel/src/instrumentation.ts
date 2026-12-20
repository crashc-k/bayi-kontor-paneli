// Sunucu açılışında kurulum + örnek veri (singleton; hot-reload'da tekrarlanmaz).
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureReady } = await import("./server/bootstrap");
    await ensureReady();
    console.log("[panel] veritabanı hazır");
  }
}
