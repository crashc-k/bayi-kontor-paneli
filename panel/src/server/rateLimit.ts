import { pool } from "./bootstrap";
import { ApiError } from "./http";

// Kalıcı (PostgreSQL) deneme sınırı: aynı anahtar için 15 dk içinde en çok `max` (varsayılan 10) deneme.
// Sunucu yeniden başlasa ya da serverless örnek değişse bile sıfırlanmaz.
const WINDOW_MINUTES = 15;
const MAX_ATTEMPTS = 10;

// Parola/kod denenmeden ÖNCE çağrılır. Artırma ve okuma tek ifadede olduğu için
// aynı anda gelen istekler sınırı birlikte geçemez.
export async function consumeAttempt(key: string, max = MAX_ATTEMPTS) {
  const r = await pool.query(
    `INSERT INTO login_attempts (key, count, reset_at)
     VALUES ($1, 1, NOW() + INTERVAL '${WINDOW_MINUTES} minutes')
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN login_attempts.reset_at <= NOW() THEN 1 ELSE login_attempts.count + 1 END,
       reset_at = CASE WHEN login_attempts.reset_at <= NOW() THEN NOW() + INTERVAL '${WINDOW_MINUTES} minutes' ELSE login_attempts.reset_at END
     RETURNING count`,
    [key]
  );
  if (Number(r.rows[0].count) > max) {
    throw new ApiError(429, "TOO_MANY_ATTEMPTS", "Çok fazla hatalı deneme. Lütfen 15 dakika sonra tekrar deneyin.");
  }
}

export async function clearAttempts(key: string) {
  await pool.query(`DELETE FROM login_attempts WHERE key = $1`, [key]);
}
