import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bayi Kontör Paneli",
    short_name: "Bayi Kontör",
    description: "Bayi bakiyeli yurtiçi, uluslararası ve dijital/e-pin yükleme paneli",
    start_url: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f6f5f3",
    theme_color: "#0f5f57",
    lang: "tr",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icons/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
