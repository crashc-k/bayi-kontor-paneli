import { getWalletStatement } from "@shared/features";
import { pool } from "@/server/bootstrap";
import { requireUser } from "@/server/auth";
import { errorResponse, json, optInt } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const userId = (await requireUser(req)).id;
    const sp = new URL(req.url).searchParams;
    const st = await getWalletStatement(userId, {
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
      limit: optInt(sp, "limit"),
      offset: optInt(sp, "offset"),
    });
    // Servis note kolonunu seçmez; banka referansı için ayrı sorgu ile zenginleştirilir.
    const ids = st.entries.map((e: { id: string }) => e.id);
    const notes = new Map<string, string>();
    if (ids.length) {
      const n = await pool.query(`SELECT id, note FROM wallet_ledger WHERE id = ANY($1::uuid[]) AND note IS NOT NULL`, [ids]);
      for (const r of n.rows) notes.set(r.id, r.note);
    }
    const entries = st.entries.map((e: { id: string }) => ({ ...e, note: notes.get(e.id) ?? null }));
    return json({ entries, totals: st.totals, limit: st.limit, offset: st.offset });
  } catch (e) {
    return errorResponse(e);
  }
}
