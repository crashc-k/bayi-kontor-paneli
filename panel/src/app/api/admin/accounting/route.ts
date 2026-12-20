import { getAccountingReport } from "@shared/features";
import { ensureReady } from "@/server/bootstrap";
import { requireDevOrLocal } from "@/server/guards";
import { ApiError, errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(v: unknown): string {
  let s = v instanceof Date ? v.toISOString() : v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // CSV/Excel formül enjeksiyonu
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csvResponse(filename: string, cols: readonly string[], rows: Record<string, unknown>[]) {
  const csv =
    "\uFEFF" + [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\r\n") + "\r\n";
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

// Yönetici / SMMM muhasebe raporu ucu. Üretimde gerçek auth gelene kadar 403 ADMIN_DISABLED.
export async function GET(req: Request) {
  try {
    requireDevOrLocal();
    await ensureReady();

    const sp = new URL(req.url).searchParams;
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;
    const format = sp.get("format") || "json";
    if (format !== "json" && format !== "csv") throw new ApiError(400, "INVALID_FORMAT");
    const part = sp.get("part") || "sales";
    if (part !== "sales" && part !== "deposits") throw new ApiError(400, "INVALID_PART");

    if (format === "csv") {
      const report = await getAccountingReport({ from, to, includeRows: part === "sales" });
      if (part === "deposits") {
        const cols = ["id", "created_at", "dealer_email", "amount", "bank_reference", "note"] as const;
        return csvResponse("smmm-havale-listesi.csv", cols, report.deposits as unknown as Record<string, unknown>[]);
      }
      const cols = [
        "id",
        "created_at",
        "dealer_email",
        "tax_type",
        "country",
        "operator",
        "package_title",
        "target_phone",
        "sale_amount",
        "cost_amount",
        "margin_amount",
        "estimated_vat",
        "provider_ref",
      ] as const;
      return csvResponse("smmm-satis-raporu.csv", cols, (report.salesRows ?? []) as unknown as Record<string, unknown>[]);
    }

    return json(await getAccountingReport({ from, to, includeRows: false }));
  } catch (e) {
    return errorResponse(e);
  }
}
