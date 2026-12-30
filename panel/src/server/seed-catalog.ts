// CLI: Sadece paket kataloğunu (yurtiçi, uluslararası, PUBG/TikTok/Imo) hedef DB'ye güvenle ekler.
// Demo kullanıcı, demo şifre veya sahte işlem OLUŞTURMAZ. Mevcut paketleri ezmez.
import "dotenv/config";
import { pool } from "@shared/db";
import { setup } from "@shared/setup";
import { seedCatalogPackages } from "./seed";

async function main() {
  await setup({ keepOpen: true });
  const added = await seedCatalogPackages();
  const total = (await pool.query(`SELECT COUNT(*)::int AS c FROM packages WHERE is_active = TRUE`)).rows[0].c as number;
  const epin = (await pool.query(`SELECT COUNT(*)::int AS c FROM packages WHERE category = 'EPIN' AND is_active = TRUE`)).rows[0].c as number;
  console.log(`Katalog senkronize edildi: +${added} yeni paket, toplam aktif: ${total} (EPIN/dijital: ${epin})`);
  await pool.end();
}

main().catch((err) => {
  console.error("Katalog hatası:", err);
  process.exit(1);
});
