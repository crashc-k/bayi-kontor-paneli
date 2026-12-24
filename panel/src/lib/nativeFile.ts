// Android uygulaması (Capacitor) için indirme ve yazdırma mantığı. Bağımlılıklar dışarıdan verilir (test edilebilir);
// gerçek köprü nativeActions.ts'tedir. Tarayıcı ve PWA'da buradaki yerel yol hiç çalışmaz.

export type NativeError = "update" | "auth" | "forbidden" | "server" | "network" | "source" | "file" | "share" | "print";

export type NativeOutcome =
  | { kind: "shared" | "printSent" | "printClosed" | "cancelled" | "busy" }
  | { kind: "error"; error: NativeError };

export type NativeDeps = {
  origin: () => string;
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  hasPlugin: (name: "Filesystem" | "Share" | "Yazdir") => boolean;
  // Geçici klasörü boşaltır, dosyayı yazar ve file:// adresini döndürür.
  writeTemp: (name: string, base64: string) => Promise<string>;
  clearTemp: () => Promise<void>;
  share: (uri: string, title: string) => Promise<void>;
  print: (name: string) => Promise<{ status?: string }>;
};

const EXT_BY_TYPE: Record<string, string> = {
  "text/csv": "csv",
  "application/json": "json",
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
};

// Yol ayracı, denetim karakteri, baştaki nokta ve uzantı hilesi kalmaz; Türkçe harfler korunur.
export function safeFileName(raw: string, ext: string): string {
  const base = (raw.normalize("NFC").split(/[/\\]/).pop() ?? "")
    .replace(/[\p{Cc}\p{Cf}<>:"|?*#%]/gu, "")
    .replace(/^[.\s]+|[.\s]+$/g, "");
  const suffix = `.${ext}`;
  const stem = base.toLowerCase().endsWith(suffix) ? base.slice(0, -suffix.length) : base;
  const short = [...stem].slice(0, 80).join("").replace(/[.\s]+$/, "");
  return `${short || "dosya"}${suffix}`;
}

export function dispositionFileName(header: string | null): string | null {
  if (!header) return null;
  const extended = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (extended) {
    try {
      return decodeURIComponent(extended[1].trim());
    } catch {
      /* bozuk kodlama: düz filename'e bak */
    }
  }
  const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(header);
  return (plain?.[1] ?? plain?.[2])?.trim() || null;
}

// Yalnız kendi sunucumuzun API adresi indirilir.
export function ownApiUrl(href: string, origin: string): string | null {
  try {
    const url = new URL(href, origin);
    if (url.origin !== new URL(origin).origin || !url.pathname.startsWith("/api/")) return null;
    return url.href;
  } catch {
    return null;
  }
}

// Baytlar olduğu gibi taşınır (res.text() CSV BOM'unu silerdi).
export function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

const fail = (error: NativeError): NativeOutcome => ({ kind: "error", error });
const isCancel = (e: unknown) => /cancell?ed/i.test(e instanceof Error ? e.message : String((e as { message?: unknown })?.message ?? e));

export function createNativeFile(deps: NativeDeps) {
  let busy = false; // çift dokunma ikinci ekran açmasın

  async function locked(work: () => Promise<NativeOutcome>): Promise<NativeOutcome> {
    if (busy) return { kind: "busy" };
    busy = true;
    try {
      return await work();
    } finally {
      busy = false;
    }
  }

  async function download(href: string, fallbackName: string, onStart?: () => void): Promise<NativeOutcome> {
    return locked(async () => {
      if (!deps.hasPlugin("Filesystem") || !deps.hasPlugin("Share")) return fail("update");
      const url = ownApiUrl(href, deps.origin());
      if (!url) return fail("source");
      onStart?.();

      let res: Response;
      let bytes: Uint8Array;
      try {
        res = await deps.fetch(url, { credentials: "same-origin", cache: "no-store", redirect: "error" });
        if (res.status === 401) return fail("auth");
        if (res.status === 403) return fail("forbidden");
        if (res.status !== 200) return fail("server");
        bytes = new Uint8Array(await res.arrayBuffer());
      } catch {
        return fail("network");
      }

      const ext = EXT_BY_TYPE[(res.headers.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase()];
      if (!ext || bytes.length === 0) return fail("file");
      const name = safeFileName(dispositionFileName(res.headers.get("Content-Disposition")) ?? fallbackName, ext);

      let uri: string;
      try {
        uri = await deps.writeTemp(name, toBase64(bytes));
      } catch {
        return fail("file");
      }
      try {
        // Dosya, seçilen uygulama okuyabilsin diye hemen silinmez; sonraki indirmede ve açılışta silinir.
        await deps.share(uri, name);
        return { kind: "shared" };
      } catch (e) {
        await deps.clearTemp().catch(() => {});
        return isCancel(e) ? { kind: "cancelled" } : fail("share");
      }
    });
  }

  async function print(name: string): Promise<NativeOutcome> {
    return locked(async () => {
      if (!deps.hasPlugin("Yazdir")) return fail("update");
      try {
        const { status } = await deps.print(name);
        if (status === "cancelled") return { kind: "cancelled" };
        return { kind: status === "sent" ? "printSent" : "printClosed" };
      } catch {
        return fail("print");
      }
    });
  }

  return { download, print };
}
