import path from "node:path";
import type { NextConfig } from "next";

// Paylaşılan servisler ../neon-topup-test altında (aynen kullanılır, kopyalanmaz).
// turbopack.root bir üst klasör: dışarıdaki .ts dosyaları çözülebilsin. Webpack için externalDir.
const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next", // ikinci dev sunucusu için ayrı klasör (örn. NEXT_DIST_DIR=.next-3300)
  experimental: { externalDir: true },
  turbopack: {
    root: path.join(__dirname, ".."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  devIndicators: { position: "bottom-right" },
  serverExternalPackages: ["@electric-sql/pglite", "@neondatabase/serverless", "ws", "dotenv"],
};

export default nextConfig;
