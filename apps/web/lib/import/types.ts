/**
 * Contrato genérico para importar tablas desde Excel/CSV con un wizard guiado.
 * Cada tabla define un ImportConfig y lo pasa al <ImportWizard/> (o al
 * TableToolbar). El wizard se encarga de plantilla, mapeo, validación y preview;
 * la inserción real ocurre en la server action `onImport`.
 */

export type ImportField = {
  /** Clave destino en la fila normalizada. */
  key: string;
  /** Encabezado humano (idealmente igual al de exportar). */
  label: string;
  required?: boolean;
  /** Texto de ejemplo para la plantilla y la ayuda. */
  example?: string;
  /** Ayuda corta mostrada en el paso de mapeo. */
  hint?: string;
};

export type ImportRowError = {
  /** Fila del archivo (1-based, sin contar encabezado). */
  row: number;
  message: string;
};

export type ImportResult = {
  imported: number;
  skipped: number;
  errors: ImportRowError[];
};

export type ImportConfig = {
  /** Nombre plural en español: "clientes", "productos"… */
  entityLabel: string;
  /** Nombre de archivo de la plantilla (sin extensión). */
  templateName: string;
  fields: ImportField[];
  /**
   * Server action: recibe filas ya mapeadas (clave destino → valor crudo en
   * string) y devuelve el resultado. La validación de negocio y el insert
   * viven aquí (server), no en el cliente.
   */
  onImport: (rows: Record<string, string>[]) => Promise<ImportResult>;
};

/** Normaliza un encabezado para emparejar columnas de forma laxa. */
export function normalizeHeader(s: string): string {
  return s
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}
