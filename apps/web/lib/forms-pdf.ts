import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { createElement as h, type ReactElement } from "react";
import { sanitizeValues, visibleFields } from "@/lib/form-schema";
import type {
  Field,
  FormSchemaV2,
  FormValues,
  PhotoRef,
  TableValue,
  YesNoValue,
} from "@/lib/form-schema";

/**
 * Generador de PDF de formularios e historias clínicas.
 *
 * Sale con la identidad del tenant (logo + nombre) y respeta la estructura del
 * schema v2: secciones, grupos de casillas, rejillas Sí/No, tablas y fotos
 * antes/después. Las imágenes van embebidas como buffers porque el render
 * ocurre en el servidor y el bucket de fotos es privado.
 */

const INK = "#0f172a";
const MUTED = "#64748b";
const LINE = "#e2e8f0";
const SOFT = "#f8fafc";

const styles = StyleSheet.create({
  page: { paddingTop: 32, paddingBottom: 48, paddingHorizontal: 34, fontFamily: "Helvetica", fontSize: 9.5, color: INK },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottom: `1px solid ${LINE}`, paddingBottom: 10, marginBottom: 14 },
  headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
  logo: { width: 54, height: 54, objectFit: "contain" },
  brand: { fontSize: 14, fontFamily: "Helvetica-Bold" },
  meta: { fontSize: 8, color: MUTED, textAlign: "right" },

  docTitle: { fontSize: 15, fontFamily: "Helvetica-Bold", textAlign: "center", marginBottom: 2 },
  docSubtitle: { fontSize: 9, color: MUTED, textAlign: "center", marginBottom: 14 },

  draftBadge: { alignSelf: "center", marginBottom: 10, paddingVertical: 3, paddingHorizontal: 8, borderRadius: 4, backgroundColor: "#fef3c7", color: "#92400e", fontSize: 8, fontFamily: "Helvetica-Bold" },

  section: { marginBottom: 12 },
  sectionTitle: { fontSize: 10, fontFamily: "Helvetica-Bold", marginBottom: 6, paddingBottom: 3, borderBottom: `1px solid ${LINE}` },

  fieldRow: { flexDirection: "row", flexWrap: "wrap" },
  fieldCell: { width: "50%", paddingRight: 8, marginBottom: 6 },
  fieldCellFull: { width: "100%", marginBottom: 6 },
  fieldLabel: { fontSize: 7.5, color: MUTED, marginBottom: 1.5, textTransform: "uppercase", letterSpacing: 0.3 },
  fieldValue: { fontSize: 9.5 },

  blockLabel: { fontSize: 8, fontFamily: "Helvetica-Bold", color: MUTED, marginBottom: 4, marginTop: 2 },

  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 4, marginBottom: 6 },
  chip: { paddingVertical: 2, paddingHorizontal: 6, backgroundColor: SOFT, border: `1px solid ${LINE}`, borderRadius: 3, fontSize: 8.5 },

  tableHeadRow: { flexDirection: "row", backgroundColor: SOFT, borderTop: `1px solid ${LINE}`, borderBottom: `1px solid ${LINE}` },
  tableRow: { flexDirection: "row", borderBottom: `1px solid ${LINE}` },
  th: { fontSize: 7.5, fontFamily: "Helvetica-Bold", padding: 4, color: MUTED },
  td: { fontSize: 8.5, padding: 4 },

  yesnoRow: { flexDirection: "row", justifyContent: "space-between", borderBottom: `1px solid ${LINE}`, paddingVertical: 3 },
  yesnoQ: { fontSize: 9, flex: 1, paddingRight: 8 },
  yesnoA: { fontSize: 9, fontFamily: "Helvetica-Bold", width: 40, textAlign: "right" },

  photoGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  photoCard: { width: 118, marginBottom: 8 },
  photoImg: { width: 118, height: 150, objectFit: "cover", borderRadius: 4, border: `1px solid ${LINE}` },
  photoCaption: { fontSize: 7, color: MUTED, marginTop: 2 },

  signatureBox: { marginTop: 18, paddingTop: 10, borderTop: `1px solid ${LINE}` },
  signatureImg: { width: 190, height: 78, marginTop: 2 },

  footer: { position: "absolute", bottom: 22, left: 34, right: 34, fontSize: 7, color: "#94a3b8", textAlign: "center", borderTop: `1px solid #f1f5f9`, paddingTop: 5 },
});

export type PdfImageData = { data: Buffer; format: "png" | "jpg" };

export type PdfPhoto = { image: PdfImageData; caption?: string; kindLabel?: string };

export type PdfBlock =
  | { kind: "fields"; items: { label: string; value: string; full?: boolean }[] }
  | { kind: "chips"; label: string; items: string[] }
  | { kind: "yesno"; label: string; rows: { row: string; answer: string }[] }
  | { kind: "table"; label: string; columns: string[]; rows: string[][] }
  | { kind: "photos"; label: string; photos: PdfPhoto[] };

export type PdfSection = { title: string; description?: string; blocks: PdfBlock[] };

export type FormPdfPayload = {
  tenantName: string;
  logo?: PdfImageData | null;
  documentTitle: string;
  documentSubtitle?: string | null;
  clientName: string;
  sections: PdfSection[];
  signature?: { dataUrl: string; signedAt: Date; ip?: string | null } | null;
  signatures?: { role: string; name: string; document: string; dataUrl: string; signedAt: Date; ip?: string | null }[];
  generatedAt: Date;
  isDraft?: boolean;
};

/* ── Conversión schema + valores → secciones del PDF ─────────────────────── */

const moneyFmt = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });

function displayScalar(field: Field, value: unknown): string {
  if (field.type === "boolean") return value ? "Sí" : "No";
  if (value === null || value === undefined || value === "") return "—";
  if ("format" in field && field.format === "money") {
    const n = Number(value);
    if (Number.isFinite(n)) return `$ ${moneyFmt.format(n)}`;
  }
  return String(value);
}

/**
 * Traduce el schema y los valores guardados a la estructura que dibuja el PDF.
 * Recibe las fotos ya descargadas porque la descarga es asíncrona y el árbol
 * del PDF se construye de forma síncrona.
 */
export function buildPdfSections(
  schema: FormSchemaV2,
  values: FormValues,
  photosByField: Record<string, PdfPhoto[]> = {},
): PdfSection[] {
  const safe = sanitizeValues(schema, values);
  const visible = new Set(visibleFields(schema, safe).map((field) => field.key));
  return schema.sections.map((section) => {
    const blocks: PdfBlock[] = [];
    let pendingFields: { label: string; value: string; full?: boolean }[] = [];

    const flushFields = () => {
      if (pendingFields.length) {
        blocks.push({ kind: "fields", items: pendingFields });
        pendingFields = [];
      }
    };

    for (const field of section.fields) {
      if (!visible.has(field.key)) continue;
      const value = safe[field.key];

      switch (field.type) {
        case "checkgroup": {
          flushFields();
          const items = Array.isArray(value) ? (value as string[]) : [];
          blocks.push({ kind: "chips", label: field.label, items });
          break;
        }
        case "yesno": {
          flushFields();
          const answers = (value ?? {}) as YesNoValue;
          blocks.push({
            kind: "yesno",
            label: field.label,
            rows: field.rows.map((row) => ({
              row,
              answer: answers[row] === "si" ? "Sí" : answers[row] === "no" ? "No" : "—",
            })),
          });
          break;
        }
        case "table": {
          flushFields();
          const rows = (Array.isArray(value) ? (value as TableValue) : [])
            // Filas totalmente vacías no aportan nada al documento impreso.
            .filter((r) => Object.values(r ?? {}).some((c) => String(c ?? "").trim()))
            .map((r) =>
              field.columns.map((c) => {
                const cell = String(r[c.key] ?? "").trim();
                if (!cell) return "—";
                if (c.format === "money") {
                  const n = Number(cell);
                  if (Number.isFinite(n)) return `$ ${moneyFmt.format(n)}`;
                }
                return cell;
              }),
            );
          blocks.push({
            kind: "table",
            label: field.label,
            columns: field.columns.map((c) => c.label),
            rows,
          });
          break;
        }
        case "photos": {
          flushFields();
          blocks.push({
            kind: "photos",
            label: field.label,
            photos: photosByField[field.key] ?? [],
          });
          break;
        }
        case "textarea": {
          pendingFields.push({ label: field.label, value: displayScalar(field, value), full: true });
          break;
        }
        default: {
          pendingFields.push({
            label: field.label,
            value: displayScalar(field, value),
            full: field.width === "full",
          });
        }
      }
    }

    flushFields();
    return { title: section.title, description: section.description, blocks };
  });
}

/** Fotos del schema, en el orden antes → después → otras. */
export function orderPhotos(photos: PhotoRef[]): PhotoRef[] {
  const rank = { before: 0, after: 1, other: 2 } as const;
  return [...photos].sort(
    (a, b) => (rank[a.kind ?? "other"] ?? 2) - (rank[b.kind ?? "other"] ?? 2),
  );
}

export function photoKindLabel(kind?: PhotoRef["kind"]): string {
  return kind === "before" ? "Antes" : kind === "after" ? "Después" : "Registro";
}

/* ── Render ──────────────────────────────────────────────────────────────── */

function renderBlock(block: PdfBlock, i: number): ReactElement | null {
  switch (block.kind) {
    case "fields":
      return h(
        View,
        { key: i, style: styles.fieldRow },
        ...block.items.map((item, j) =>
          h(
            View,
            { key: j, style: item.full ? styles.fieldCellFull : styles.fieldCell },
            h(Text, { style: styles.fieldLabel, minPresenceAhead: 18 }, item.label),
            h(Text, { style: styles.fieldValue }, item.value),
          ),
        ),
      );

    case "chips":
      return h(
        View,
        { key: i },
        h(Text, { style: styles.blockLabel }, block.label.toUpperCase()),
        block.items.length === 0
          ? h(Text, { style: styles.fieldValue }, "Ninguno")
          : h(
              View,
              { style: styles.chipWrap },
              ...block.items.map((chip, j) => h(Text, { key: j, style: styles.chip }, chip)),
            ),
      );

    case "yesno":
      return h(
        View,
        { key: i },
        h(Text, { style: styles.blockLabel }, block.label.toUpperCase()),
        ...block.rows.map((r, j) =>
          h(
            View,
            { key: j, style: styles.yesnoRow },
            h(Text, { style: styles.yesnoQ }, r.row),
            h(Text, { style: styles.yesnoA }, r.answer),
          ),
        ),
      );

    case "table": {
      const w = `${100 / Math.max(block.columns.length, 1)}%`;
      return h(
        View,
        { key: i, wrap: false },
        h(Text, { style: styles.blockLabel }, block.label.toUpperCase()),
        h(
          View,
          { style: styles.tableHeadRow },
          ...block.columns.map((col, j) =>
            h(Text, { key: j, style: { ...styles.th, width: w } }, col),
          ),
        ),
        block.rows.length === 0
          ? h(
              View,
              { style: styles.tableRow },
              h(Text, { style: { ...styles.td, color: MUTED } }, "Sin registros"),
            )
          : block.rows.map((row, j) =>
              h(
                View,
                { key: j, style: styles.tableRow },
                ...row.map((cell, k) => h(Text, { key: k, style: { ...styles.td, width: w } }, cell)),
              ),
            ),
      );
    }

    case "photos":
      return h(
        View,
        { key: i },
        h(Text, { style: styles.blockLabel }, block.label.toUpperCase()),
        block.photos.length === 0
          ? h(Text, { style: styles.fieldValue }, "Sin fotografías")
          : h(
              View,
              { style: styles.photoGrid },
              ...block.photos.map((p, j) =>
                h(
                  View,
                  { key: j, style: styles.photoCard, wrap: false },
                  h(Image, { src: p.image, style: styles.photoImg }),
                  h(
                    Text,
                    { style: styles.photoCaption },
                    [p.kindLabel, p.caption].filter(Boolean).join(" · ") || " ",
                  ),
                ),
              ),
            ),
      );

    default:
      return null;
  }
}

function buildTree(payload: FormPdfPayload) {
  const generated = payload.generatedAt.toLocaleString("es-CO", {
    dateStyle: "long",
    timeStyle: "short",
  });

  return h(
    Document,
    { title: payload.documentTitle, author: payload.tenantName },
    h(
      Page,
      { size: "A4", style: styles.page },

      // Encabezado con la identidad del tenant
      h(
        View,
        { style: styles.header, fixed: true },
        h(
          View,
          { style: styles.headerLeft },
          payload.logo ? h(Image, { src: payload.logo, style: styles.logo }) : null,
          h(Text, { style: styles.brand }, payload.tenantName),
        ),
        h(Text, { style: styles.meta }, `Generado: ${generated}`),
      ),

      h(Text, { style: styles.docTitle }, payload.documentTitle),
      payload.documentSubtitle
        ? h(Text, { style: styles.docSubtitle }, payload.documentSubtitle)
        : null,

      payload.isDraft
        ? h(Text, { style: styles.draftBadge }, "BORRADOR — SIN FIRMAR")
        : null,

      ...payload.sections.map((section, i) =>
        h(
          View,
          { key: i, style: styles.section },
          h(Text, { style: styles.sectionTitle }, section.title),
          section.description
            ? h(Text, { style: { fontSize: 9, lineHeight: 1.5, marginBottom: 8 } }, section.description)
            : null,
          ...section.blocks.map((block, j) => renderBlock(block, j)),
        ),
      ),

      ...(payload.signatures ?? (payload.signature ? [{ ...payload.signature, role: "client", name: payload.clientName, document: "" }] : [])).map((signature, i) => h(
        View,
        { key: `signature-${i}`, style: styles.signatureBox, wrap: false },
        h(Text, { style: styles.fieldLabel }, ({ client: "Firma del cliente", professional: "Firma del profesional", guardian: "Firma del representante", supervisor: "Firma del supervisor" } as Record<string, string>)[signature.role] ?? "Firma"),
        h(Image, { src: signature.dataUrl, style: styles.signatureImg }),
        h(Text, { style: { fontSize: 7.5, color: MUTED, marginTop: 3 } }, `${signature.name}${signature.document ? ` · Documento ${signature.document}` : ""} · ${signature.signedAt.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "long", timeStyle: "short" })}${signature.ip ? ` · IP ${signature.ip}` : ""}`),
      )),

      h(
        Text,
        {
          style: styles.footer,
          fixed: true,
          render: ({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) =>
            `${payload.tenantName} · ${payload.clientName} · Página ${pageNumber} de ${totalPages} · Generado con BelliSync`,
        },
      ),
    ),
  );
}

export async function renderFormPdf(payload: FormPdfPayload): Promise<Buffer> {
  // @react-pdf/renderer espera un <Document/> como raíz (no un wrapper).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return renderToBuffer(buildTree(payload) as any);
}
