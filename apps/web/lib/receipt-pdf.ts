import {
  Document,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { createElement as h } from "react";
import { formatMoney } from "@/lib/money";
import type { ReceiptData } from "@/lib/receipt-data";

const styles = StyleSheet.create({
  page: { padding: 36, fontFamily: "Helvetica", fontSize: 11, color: "#0f172a" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottom: "1px solid #e5e7eb",
    paddingBottom: 8,
    marginBottom: 16,
  },
  brand: { fontSize: 16, fontWeight: 700 },
  meta: { fontSize: 9, color: "#64748b", textAlign: "right" },
  title: { fontSize: 18, fontWeight: 700, marginBottom: 16 },
  sectionTitle: {
    fontSize: 11,
    fontWeight: 700,
    marginTop: 12,
    marginBottom: 6,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  field: { marginBottom: 8 },
  fieldLabel: { fontSize: 9, color: "#64748b", marginBottom: 2 },
  fieldValue: { fontSize: 11 },

  tableHead: {
    flexDirection: "row",
    borderBottom: "1px solid #e5e7eb",
    paddingBottom: 4,
    marginBottom: 4,
  },
  tableRow: {
    flexDirection: "row",
    borderBottom: "1px solid #f1f5f9",
    paddingVertical: 5,
  },
  colName: { flex: 1, fontSize: 10 },
  colQty: { width: 40, fontSize: 10, textAlign: "right" },
  colTotal: { width: 90, fontSize: 10, textAlign: "right" },
  headText: { fontSize: 9, color: "#64748b", textTransform: "uppercase" },

  totalRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginTop: 12,
    paddingTop: 8,
    borderTop: "1px solid #e5e7eb",
  },
  totalLabel: { fontSize: 12, fontWeight: 700, marginRight: 12 },
  totalValue: { fontSize: 14, fontWeight: 700 },

  footer: {
    position: "absolute",
    bottom: 24,
    left: 36,
    right: 36,
    fontSize: 8,
    color: "#94a3b8",
    textAlign: "center",
    borderTop: "1px solid #f1f5f9",
    paddingTop: 6,
  },
});

function buildReceiptTree(data: ReceiptData) {
  const money = (cents: number) => formatMoney(cents, data.currency);

  return h(
    Document,
    {},
    h(
      Page,
      { size: "A4", style: styles.page },

      h(
        View,
        { style: styles.header },
        h(Text, { style: styles.brand }, data.businessName),
        h(
          View,
          {},
          h(Text, { style: styles.meta }, `Recibo #${data.folio}`),
          h(Text, { style: styles.meta }, data.date),
        ),
      ),

      h(Text, { style: styles.title }, "Comprobante de pago"),

      data.clientName
        ? h(
            View,
            { style: styles.field },
            h(Text, { style: styles.fieldLabel }, "Cliente"),
            h(Text, { style: styles.fieldValue }, data.clientName),
          )
        : null,

      h(
        View,
        { style: styles.field },
        h(Text, { style: styles.fieldLabel }, "Método de pago"),
        h(Text, { style: styles.fieldValue }, data.method),
      ),

      h(Text, { style: styles.sectionTitle }, "Detalle"),

      h(
        View,
        { style: styles.tableHead },
        h(Text, { style: [styles.colName, styles.headText] }, "Artículo"),
        h(Text, { style: [styles.colQty, styles.headText] }, "Cant."),
        h(Text, { style: [styles.colTotal, styles.headText] }, "Valor"),
      ),

      ...data.items.map((it, i) =>
        h(
          View,
          { style: styles.tableRow, key: i },
          h(Text, { style: styles.colName }, it.name),
          h(Text, { style: styles.colQty }, String(it.qty)),
          h(Text, { style: styles.colTotal }, money(it.totalCents)),
        ),
      ),

      h(
        View,
        { style: styles.totalRow },
        h(Text, { style: styles.totalLabel }, "Total"),
        h(Text, { style: styles.totalValue }, money(data.totalCents)),
      ),

      h(
        Text,
        { style: styles.footer, fixed: true },
        `${data.businessName} · Comprobante generado por BelliSync`,
      ),
    ),
  );
}

export async function renderReceiptPdf(data: ReceiptData): Promise<Buffer> {
  // @react-pdf/renderer espera un <Document/> como raíz (no un wrapper).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return renderToBuffer(buildReceiptTree(data) as any);
}
