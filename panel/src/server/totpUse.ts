import { pool } from "./bootstrap";
import { matchTotpStep } from "./totp";

// Her kod bir kez geçer: son kullanılan zaman adımı saklanır ve yalnız ileri gider. Koşul tek
// UPDATE içinde olduğu için aynı kodla gelen eşzamanlı isteklerden yalnız biri "OK" alır.
// Anahtar bu arada değiştiyse de satır güncellenmez.
export async function consumeTotp(userId: string, secret: string, code: string): Promise<"OK" | "WRONG" | "REUSED"> {
  const step = matchTotpStep(secret, code);
  if (step === null) return "WRONG";
  const r = await pool.query(
    `UPDATE users SET totp_last_step = $1
     WHERE id = $2 AND totp_secret = $3 AND (totp_last_step IS NULL OR totp_last_step < $1)`,
    [step, userId, secret]
  );
  return r.rowCount ? "OK" : "REUSED";
}
