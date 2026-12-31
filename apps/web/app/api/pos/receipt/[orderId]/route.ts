import { NextResponse } from "next/server";
import { requireMembership } from "@/lib/require-membership";
import { buildReceiptData } from "@/lib/receipt-data";
import { renderReceiptPdf } from "@/lib/receipt-pdf";

/**
 * Descarga el recibo de una orden en PDF. Mismo comprobante que se envía por
 * email, para compartir por cualquier otro medio.
 *
 * `buildReceiptData` filtra por tenant, así que una orden de otro tenant
 * devuelve 404.
 */
export async function GET(
  _req: Request,
  ctx: { params: Promise<{ orderId: string }> },
): Promise<NextResponse> {
  const member = await requireMembership();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { orderId } = await ctx.params;
  const data = await buildReceiptData(orderId, member.tenantId);
  if (!data) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const pdf = await renderReceiptPdf(data);

  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="recibo-${data.folio}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
