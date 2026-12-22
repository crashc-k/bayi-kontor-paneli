import { pool } from "@/server/bootstrap";
import { requireUser } from "@/server/auth";
import { errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TZ = "Europe/Istanbul";

export async function GET(req: Request) {
  try {
    const user = await requireUser(req);
    const sp = new URL(req.url).searchParams;
    const from = sp.get("from") || null;
    const to = sp.get("to") || null;
    const isAdmin = user.role === "ADMIN";

    const params: unknown[] = [];
    const where: string[] = [`t.status = 'SUCCESS'`];
    if (!isAdmin) {
      params.push(user.id);
      where.push(`t.user_id = $${params.length}`);
    }
    if (from) {
      params.push(from);
      where.push(`t.created_at >= $${params.length}::timestamptz`);
    }
    if (to) {
      params.push(to);
      where.push(`t.created_at < $${params.length}::timestamptz`);
    }
    const cond = where.join(" AND ");

    const sumRes = await pool.query(
      `SELECT COUNT(*)::int AS tx_count,
              COALESCE(SUM(t.amount), 0)::text AS gross_sales,
              COALESCE(SUM(COALESCE(t.cost_amount, p.cost_price)), 0)::text AS total_cost,
              COALESCE(SUM(t.amount - COALESCE(t.cost_amount, p.cost_price)), 0)::text AS net_profit,
              COUNT(*) FILTER (WHERE (t.created_at AT TIME ZONE '${TZ}')::date = (NOW() AT TIME ZONE '${TZ}')::date)::int AS today_count,
              COALESCE(SUM(t.amount) FILTER (WHERE (t.created_at AT TIME ZONE '${TZ}')::date = (NOW() AT TIME ZONE '${TZ}')::date), 0)::text AS today_sales,
              COALESCE(SUM(t.amount - COALESCE(t.cost_amount, p.cost_price)) FILTER (WHERE (t.created_at AT TIME ZONE '${TZ}')::date = (NOW() AT TIME ZONE '${TZ}')::date), 0)::text AS today_profit
       FROM transactions t
       JOIN packages p ON p.id = t.package_id
       WHERE ${cond}`,
      params
    );

    const byOp = await pool.query(
      `SELECT p.operator_name AS operator, p.country_code AS country,
              COUNT(*)::int AS tx_count,
              COALESCE(SUM(t.amount), 0)::text AS gross_sales,
              COALESCE(SUM(COALESCE(t.cost_amount, p.cost_price)), 0)::text AS total_cost,
              COALESCE(SUM(t.amount - COALESCE(t.cost_amount, p.cost_price)), 0)::text AS net_profit
       FROM transactions t
       JOIN packages p ON p.id = t.package_id
       WHERE ${cond}
       GROUP BY p.operator_name, p.country_code
       ORDER BY SUM(t.amount - COALESCE(t.cost_amount, p.cost_price)) DESC`,
      params
    );

    const byCat = await pool.query(
      `SELECT COALESCE(p.category, 'OTHER') AS category,
              COUNT(*)::int AS tx_count,
              COALESCE(SUM(t.amount), 0)::text AS gross_sales,
              COALESCE(SUM(COALESCE(t.cost_amount, p.cost_price)), 0)::text AS total_cost,
              COALESCE(SUM(t.amount - COALESCE(t.cost_amount, p.cost_price)), 0)::text AS net_profit
       FROM transactions t
       JOIN packages p ON p.id = t.package_id
       WHERE ${cond}
       GROUP BY COALESCE(p.category, 'OTHER')
       ORDER BY SUM(t.amount - COALESCE(t.cost_amount, p.cost_price)) DESC`,
      params
    );

    let byDealer: Record<string, unknown>[] = [];
    if (isAdmin) {
      const dRes = await pool.query(
        `SELECT u.email, u.full_name,
                COUNT(*)::int AS tx_count,
                COALESCE(SUM(t.amount), 0)::text AS gross_sales,
                COALESCE(SUM(COALESCE(t.cost_amount, p.cost_price)), 0)::text AS total_cost,
                COALESCE(SUM(t.amount - COALESCE(t.cost_amount, p.cost_price)), 0)::text AS net_profit
         FROM transactions t
         JOIN packages p ON p.id = t.package_id
         JOIN users u ON u.id = t.user_id
         WHERE ${cond}
         GROUP BY u.email, u.full_name
         ORDER BY SUM(t.amount - COALESCE(t.cost_amount, p.cost_price)) DESC`,
        params
      );
      byDealer = dRes.rows;
    }

    const s = sumRes.rows[0];
    const gross = Number(s.gross_sales);
    const net = Number(s.net_profit);
    return json({
      scope: isAdmin ? "all" : "self",
      summary: {
        txCount: s.tx_count,
        grossSales: s.gross_sales,
        totalCost: s.total_cost,
        netProfit: s.net_profit,
        marginPct: gross > 0 ? ((net * 100) / gross).toFixed(2) : "0.00",
        todayCount: s.today_count,
        todaySales: s.today_sales,
        todayProfit: s.today_profit,
      },
      byOperator: byOp.rows,
      byCategory: byCat.rows,
      byDealer,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
