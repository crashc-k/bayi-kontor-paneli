import { getAccountingReport } from "@shared/features";
import { requireAdmin } from "@/server/auth";
import { ApiError, errorResponse, json } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Hafif e-Fatura / e-Arşiv taslağı: önceden dosya tutmaz, istek anında vergi türüne göre hazır satırlar üretir.
export async function GET(req: Request) {
  try {
    await requireAdmin(req);
    const sp = new URL(req.url).searchParams;
    const from = sp.get("from") || undefined;
    const to = sp.get("to") || undefined;
    const format = sp.get("format") || "json";
    if (format !== "json" && format !== "csv") throw new ApiError(400, "INVALID_FORMAT");

    const report = await getAccountingReport({ from, to, includeRows: false });
    const period = `${from?.slice(0, 10) ?? "tum"}_${to?.slice(0, 10) ?? "bugun"}`;

    const lines = report.byTaxType.map((b) => {
      const isVat = b.taxType === "KDV_20";
      const gross = Number(b.grossSales);
      const vat = isVat ? Number(b.estimatedVat) : 0;
      const netBase = +(gross - vat).toFixed(2);
      return {
        fatura_tipi: isVat ? "SATIS" : b.taxType === "OZEL_MATRAH" ? "OZELMATRAH" : "ISTISNA",
        vergi_kodu: b.taxType,
        aciklama:
          b.taxType === "OZEL_MATRAH"
            ? "Yurtiçi GSM Ön Ödemeli Yükleme (KDV 23/f Özel Matrah)"
            : b.taxType === "KDV_20"
              ? "Dijital Ürün / E-Pin Satışı (%20 KDV Dahil)"
              : "Yurt Dışı Telekomünikasyon Yükleme Hizmeti",
        islem_adedi: b.txCount,
        matrah_try: netBase.toFixed(2),
        kdv_orani: isVat ? 20 : 0,
        kdv_tutari_try: vat.toFixed(2),
        genel_toplam_try: gross.toFixed(2),
        maliyet_try: b.totalCost,
        brut_kar_try: b.grossMargin,
      };
    });

    if (format === "csv") {
      const cols = [
        "fatura_tipi",
        "vergi_kodu",
        "aciklama",
        "islem_adedi",
        "matrah_try",
        "kdv_orani",
        "kdv_tutari_try",
        "genel_toplam_try",
        "maliyet_try",
        "brut_kar_try",
      ] as const;
      const csv =
        "\uFEFF" +
        [cols.join(","), ...lines.map((l) => cols.map((c) => csvCell(l[c])).join(","))].join("\r\n") +
        "\r\n";
      return new Response(csv, {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="efatura-taslak-${period}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    return json({
      generatedAt: new Date().toISOString(),
      period: { from: report.from, to: report.to },
      note: "Bilgilendirme ve ön muhasebe taslağıdır; resmi e-Fatura / e-Arşiv kesimi öncesi SMMM onayı gerekir.",
      lines,
      totals: report.totals,
    });
  } catch (e) {
    return errorResponse(e);
  }
}
