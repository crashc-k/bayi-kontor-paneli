// Panelde indirme ve yazdırmanın tek giriş noktası. Tarayıcı/PWA: eski davranış. Android uygulaması: sistem ekranları.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { createNativeFile, type NativeOutcome } from "@/lib/nativeFile";

// android/app/src/main/java/com/bayikontor/panel/YazdirPlugin.java
const Yazdir = registerPlugin<{ print(options: { name: string }): Promise<{ status?: string }> }>("Yazdir");

// res/xml/file_paths.xml ve MainActivity aynı klasör adını kullanır.
const TEMP_DIR = "paylasim";

export const isAndroidApp = () => Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android";

async function clearTemp() {
  try {
    await Filesystem.rmdir({ path: TEMP_DIR, directory: Directory.Cache, recursive: true });
  } catch {
    /* klasör yok */
  }
}

const native = createNativeFile({
  origin: () => window.location.origin,
  fetch: (url, init) => window.fetch(url, init),
  hasPlugin: (name) => Capacitor.isPluginAvailable(name),
  writeTemp: async (name, data) => {
    await clearTemp();
    const r = await Filesystem.writeFile({ path: `${TEMP_DIR}/${name}`, data, directory: Directory.Cache, recursive: true });
    return r.uri;
  },
  clearTemp,
  share: async (uri, title) => {
    await Share.share({ files: [uri], title, dialogTitle: title });
  },
  print: (name) => Yazdir.print({ name }),
});

export type Notice = NativeOutcome | { kind: "preparing" };
type Listener = (notice: Notice) => void;
let listener: Listener | null = null;

export function onNotice(next: Listener) {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
}

function report(outcome: NativeOutcome) {
  if (outcome.kind !== "busy") listener?.(outcome);
}

// İndirme bağlantısının tıklaması. Uygulama dışında hiçbir şeye karışmaz (tarayıcı kendisi indirir).
export function handleDownloadClick(e: { preventDefault: () => void }, href: string, fallbackName: string) {
  if (!isAndroidApp()) return;
  e.preventDefault();
  void native.download(href, fallbackName, () => listener?.({ kind: "preparing" })).then(report);
}

// cleanup: yazdırma bitince ekranı eski haline getirir.
export function printPage(name: string, cleanup: () => void) {
  if (isAndroidApp()) {
    // WebView'da window.print ve afterprint yoktur.
    void native.print(name).then((outcome) => {
      if (outcome.kind !== "busy") cleanup();
      report(outcome);
    });
    return;
  }
  const done = () => {
    cleanup();
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
}
