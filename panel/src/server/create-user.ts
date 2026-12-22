// CLI: üretimde ilk yönetici veya bayi hesabını oluşturur/şifresini günceller.
// Kullanım: npx tsx src/server/create-user.ts <email> <fullName> <ADMIN|DEALER> <password>
import "dotenv/config";
import { pool } from "@shared/db";
import { setup } from "@shared/setup";
import { hashPassword } from "./auth";

async function main() {
  const [emailRaw, fullName, roleRaw, password] = process.argv.slice(2);
  if (!emailRaw || !fullName || !roleRaw || !password) {
    console.error("Kullanım: npx tsx src/server/create-user.ts <email> <ad_soyad> <ADMIN|DEALER> <sifre>");
    process.exit(1);
  }
  const email = emailRaw.trim().toLowerCase();
  const role = roleRaw.toUpperCase() === "ADMIN" ? "ADMIN" : "DEALER";
  if (password.length < 8) {
    console.error("Hata: şifre en az 8 karakter olmalı.");
    process.exit(1);
  }
  await setup({ keepOpen: true });
  const hash = hashPassword(password);
  const res = await pool.query(
    `INSERT INTO users (email, full_name, role, password_hash)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, role = EXCLUDED.role, password_hash = EXCLUDED.password_hash
     RETURNING id, email, role`,
    [email, fullName, role, hash]
  );
  const userId = res.rows[0].id as string;
  await pool.query(
    `INSERT INTO wallets (user_id, currency, balance) VALUES ($1, 'TRY', 0.00) ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );
  console.log("Kullanıcı hazır:", res.rows[0].email, res.rows[0].role, userId);
  await pool.end();
}

main().catch((e) => {
  console.error("Hata:", e);
  process.exit(1);
});
