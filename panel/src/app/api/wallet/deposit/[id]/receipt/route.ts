import { getDepositReceipt } from "@shared/features";
import { requireUser } from "@/server/auth";
import { ApiError, errorResponse, reqUuid } from "@/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

// Tek talebin dekontu (dosya indirme). ADMIN hepsini, bayi yalnız kendi talebini görür.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUser(req);
    const id = reqUuid((await ctx.params).id, "id");
    const data = await getDepositReceipt(id, user.role === "ADMIN" ? undefined : user.id);
    const m = data ? /^data:([a-z/]+);base64,(.*)$/i.exec(data) : null;
    const type = m?.[1].toLowerCase() ?? "";
    if (!m || !EXT[type]) throw new ApiError(404, "RECEIPT_NOT_FOUND", "Dekont bulunamadı");
    return new Response(Buffer.from(m[2], "base64"), {
      headers: {
        "Content-Type": type,
        "Content-Disposition": `attachment; filename="dekont-${id.slice(0, 8)}.${EXT[type]}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
