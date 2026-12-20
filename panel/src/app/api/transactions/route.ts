import { getTransactionHistory } from "@shared/features";
import { currentUserId } from "@/server/bootstrap";
import { ApiError, errorResponse, json, optInt } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUSES = ["PENDING", "UNKNOWN_PENDING", "SUCCESS", "FAILED"];
const CSV_MAX_ROWS = 5000;

function csvCell(v: unknown): string {
  let s = v instanceof Date ? v.toISOString() : v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // CSV/Excel formül enjeksiyonu
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function GET(req: Request) {
  try {
    const userId = await currentUserId();
    const sp = new URL(req.url).searchParams;
    // status: tek değer ya da virgüllü liste (SUCCESS,PENDING,UNKNOWN_PENDING)
    const statusRaw = sp.get("status") || "";
    const statusList = [...new Set(statusRaw.split(",").map((x) => x.trim()).filter(Boolean))];
    if (statusList.some((x) => !STATUSES.includes(x))) throw new ApiError(400, "INVALID_STATUS");
    const status = statusList.length ? statusList : undefined;
    const operator = sp.get("operator") || undefined;
    if (operator && operator.length > 60) throw new ApiError(400, "INVALID_OPERATOR");
    const refundedRaw = sp.get("refunded");
    if (refundedRaw !== null && refundedRaw !== "" && refundedRaw !== "1" && refundedRaw !== "0") throw new ApiError(400, "INVALID_REFUNDED");
    const refunded = refundedRaw === "1" ? true : refundedRaw === "0" ? false : undefined;
    const phone = sp.get("phone") || undefined;
    if (phone && !/^[+\d]{1,20}$/.test(phone)) throw new ApiError(400, "INVALID_PHONE");
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;
    const format = sp.get("format");
    if (format && format !== "csv" && format !== "json") throw new ApiError(400, "INVALID_FORMAT");
    const filter = { userId, status, operator, refunded, phone, from, to };

    if (format === "csv") {
      const rows: Record<string, unknown>[] = [];
      for (let offset = 0; rows.length < CSV_MAX_ROWS; offset += 200) {
        const page = await getTransactionHistory({ ...filter, limit: 200, offset });
        rows.push(...page.rows);
        if (page.rows.length < 200) break;
      }
      const cols = ["id", "created_at", "status", "operator", "country", "package_title", "target_phone", "amount", "provider_ref", "error_message"];
      const csv =
        "\uFEFF" + [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="islemler.csv"',
          "Cache-Control": "no-store",
        },
      });
    }

    const limit = optInt(sp, "limit");
    const offset = optInt(sp, "offset");
    const page = await getTransactionHistory({ ...filter, limit, offset });
    return json({ transactions: page.rows, limit: page.limit, offset: page.offset, hasMore: page.rows.length === page.limit });
  } catch (e) {
    return errorResponse(e);
  }
}
