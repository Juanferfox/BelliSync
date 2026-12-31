"use client";

import { useMemo, useRef, useState } from "react";
import { Button, Column, DataTable, Dialog, Dropdown, Steps } from "@/lib/primereact";
import * as XLSX from "xlsx";
import {
  normalizeHeader,
  type ImportConfig,
  type ImportResult,
} from "@/lib/import/types";

const NONE = "__none__";

type Parsed = { headers: string[]; rows: string[][] };

export function ImportWizard({
  config,
  open,
  onClose,
  onDone,
}: {
  config: ImportConfig;
  open: boolean;
  onClose: () => void;
  onDone?: () => void;
}) {
  const [step, setStep] = useState(0);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [fileName, setFileName] = useState("");
  // mapa: field.key → índice de columna del archivo (o -1)
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setStep(0);
    setParsed(null);
    setFileName("");
    setMapping({});
    setBusy(false);
    setResult(null);
    setParseError(null);
  };

  const close = () => {
    reset();
    onClose();
  };

  // ── Plantilla ────────────────────────────────────────────────────────────
  const downloadTemplate = () => {
    const header = config.fields.map((f) => f.label + (f.required ? " *" : ""));
    const example = config.fields.map((f) => f.example ?? "");
    const ws = XLSX.utils.aoa_to_sheet([header, example]);
    ws["!cols"] = config.fields.map((f) => ({
      wch: Math.min(Math.max(f.label.length, (f.example ?? "").length) + 4, 40),
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Plantilla");
    XLSX.writeFile(wb, `plantilla-${config.templateName}.xlsx`);
  };

  // ── Carga de archivo ───────────────────────────────────────────────────────
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array" });
      const ws = wb.Sheets[wb.SheetNames[0]!]!;
      const aoa = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: "" });
      const nonEmpty = aoa.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
      if (nonEmpty.length < 2) {
        setParseError("El archivo no tiene filas de datos (encabezado + al menos 1 fila).");
        return;
      }
      const headers = (nonEmpty[0] as unknown[]).map((h) => String(h ?? "").trim());
      const rows = nonEmpty.slice(1).map((r) => headers.map((_, i) => String((r as unknown[])[i] ?? "").trim()));

      // Auto-mapeo por encabezado normalizado (label o key).
      const norm = headers.map(normalizeHeader);
      const auto: Record<string, number> = {};
      for (const f of config.fields) {
        const target = [normalizeHeader(f.label), normalizeHeader(f.key)];
        auto[f.key] = norm.findIndex((h) => target.includes(h));
      }
      setParsed({ headers, rows });
      setMapping(auto);
      setFileName(file.name);
      setStep(1);
    } catch {
      setParseError("No se pudo leer el archivo. Usa .xlsx, .xls o .csv.");
    } finally {
      e.target.value = "";
    }
  };

  // ── Validación ──────────────────────────────────────────────────────────────
  const validation = useMemo(() => {
    if (!parsed) return null;
    const validRows: Record<string, string>[] = [];
    const errors: { row: number; message: string }[] = [];
    parsed.rows.forEach((cells, idx) => {
      const obj: Record<string, string> = {};
      for (const f of config.fields) {
        const col = mapping[f.key] ?? -1;
        obj[f.key] = col >= 0 ? (cells[col] ?? "").trim() : "";
      }
      const isEmpty = Object.values(obj).every((v) => v === "");
      if (isEmpty) return; // ignora filas en blanco
      const missing = config.fields.filter((f) => f.required && !obj[f.key]);
      if (missing.length > 0) {
        errors.push({ row: idx + 1, message: `Falta: ${missing.map((m) => m.label).join(", ")}` });
      } else {
        validRows.push(obj);
      }
    });
    return { validRows, errors };
  }, [parsed, mapping, config.fields]);

  const doImport = async () => {
    if (!validation) return;
    setBusy(true);
    try {
      const res = await config.onImport(validation.validRows);
      setResult(res);
      setStep(3);
      onDone?.();
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Error al importar");
    } finally {
      setBusy(false);
    }
  };

  const stepModel = [
    { label: "Archivo" },
    { label: "Mapear" },
    { label: "Revisar" },
    { label: "Resultado" },
  ];

  const previewRows = useMemo(() => {
    if (!parsed) return [];
    return parsed.rows.slice(0, 8).map((cells, idx) => {
      const obj: Record<string, string> = { __row: String(idx + 1) };
      for (const f of config.fields) {
        const col = mapping[f.key] ?? -1;
        obj[f.key] = col >= 0 ? (cells[col] ?? "") : "";
      }
      return obj;
    });
  }, [parsed, mapping, config.fields]);

  return (
    <Dialog
      header={`Importar ${config.entityLabel} desde Excel`}
      visible={open}
      onHide={close}
      style={{ width: "780px", maxWidth: "97vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <div className="grid! gap-5">
        <Steps model={stepModel} activeIndex={step} readOnly className="text-sm" />

        {/* Paso 0 — Archivo */}
        {step === 0 && (
          <div className="grid! gap-4">
            <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm leading-6">
              <p className="m-0 font-semibold">Paso a paso</p>
              <ol className="m-0 mt-2 list-decimal pl-5 text-color-secondary">
                <li>Descarga la plantilla con las columnas correctas.</li>
                <li>Llena una fila por {config.entityLabel.replace(/s$/, "")}. Las columnas con <b>*</b> son obligatorias.</li>
                <li>Sube el archivo (.xlsx, .xls o .csv). Revisa el mapeo y la vista previa.</li>
                <li>Confirma la importación.</li>
              </ol>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button icon="pi pi-download" label="Descargar plantilla" outlined onClick={downloadTemplate} />
              <Button icon="pi pi-upload" label="Subir archivo" onClick={() => fileRef.current?.click()} />
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={onFile}
              />
            </div>
            {parseError && <p className="m-0 text-sm text-red-600">{parseError}</p>}
          </div>
        )}

        {/* Paso 1 — Mapeo */}
        {step === 1 && parsed && (
          <div className="grid! gap-4">
            <p className="m-0 text-sm text-color-secondary">
              Archivo <b>{fileName}</b> · {parsed.rows.length} fila(s). Empareja cada
              campo con la columna correspondiente de tu archivo.
            </p>
            <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
              {config.fields.map((f) => (
                <div key={f.key} className="flex flex-col gap-1">
                  <label className="text-xs font-medium">
                    {f.label} {f.required && <span className="text-red-500">*</span>}
                  </label>
                  <Dropdown
                    value={String(mapping[f.key] ?? -1)}
                    options={[
                      { label: "— no importar —", value: NONE },
                      ...parsed.headers.map((h, i) => ({ label: h || `Columna ${i + 1}`, value: String(i) })),
                    ]}
                    onChange={(e) =>
                      setMapping((m) => ({ ...m, [f.key]: e.value === NONE ? -1 : Number(e.value) }))
                    }
                    className="w-full"
                  />
                  {f.hint && <small className="text-xs text-muted-foreground">{f.hint}</small>}
                </div>
              ))}
            </div>
            <div className="flex justify-between">
              <Button outlined label="Atrás" icon="pi pi-arrow-left" onClick={() => setStep(0)} />
              <Button
                label="Revisar"
                icon="pi pi-arrow-right"
                iconPos="right"
                disabled={config.fields.some((f) => f.required && (mapping[f.key] ?? -1) < 0)}
                onClick={() => setStep(2)}
              />
            </div>
          </div>
        )}

        {/* Paso 2 — Revisar */}
        {step === 2 && parsed && validation && (
          <div className="grid! gap-4">
            <div className="flex flex-wrap gap-3">
              <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">
                {validation.validRows.length} válidas
              </span>
              {validation.errors.length > 0 && (
                <span className="rounded-full bg-red-100 px-3 py-1 text-sm font-semibold text-red-700">
                  {validation.errors.length} con error (se omiten)
                </span>
              )}
            </div>

            <div className="min-w-0 overflow-x-auto rounded-xl border border-border">
              <DataTable value={previewRows} size="small" className="vs-table" emptyMessage="Sin filas">
                <Column field="__row" header="#" style={{ width: "3rem" }} />
                {config.fields.map((f) => (
                  <Column key={f.key} field={f.key} header={f.label} />
                ))}
              </DataTable>
            </div>
            {parsed.rows.length > previewRows.length && (
              <p className="m-0 text-xs text-color-secondary">
                Mostrando {previewRows.length} de {parsed.rows.length} filas.
              </p>
            )}

            {validation.errors.length > 0 && (
              <div className="max-h-32 overflow-y-auto rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {validation.errors.slice(0, 20).map((e) => (
                  <div key={e.row}>Fila {e.row}: {e.message}</div>
                ))}
                {validation.errors.length > 20 && <div>… y {validation.errors.length - 20} más.</div>}
              </div>
            )}

            {parseError && <p className="m-0 text-sm text-red-600">{parseError}</p>}

            <div className="flex justify-between">
              <Button outlined label="Atrás" icon="pi pi-arrow-left" onClick={() => setStep(1)} disabled={busy} />
              <Button
                label={`Importar ${validation.validRows.length}`}
                icon="pi pi-check"
                loading={busy}
                disabled={busy || validation.validRows.length === 0}
                onClick={doImport}
              />
            </div>
          </div>
        )}

        {/* Paso 3 — Resultado */}
        {step === 3 && result && (
          <div className="grid! gap-4 text-center">
            <i className="pi pi-check-circle mx-auto text-5xl text-green-500" />
            <p className="m-0 text-lg font-bold">
              {result.imported} {config.entityLabel} importados
            </p>
            {result.skipped > 0 && (
              <p className="m-0 text-sm text-color-secondary">{result.skipped} omitidos.</p>
            )}
            {result.errors.length > 0 && (
              <div className="mx-auto max-h-32 max-w-md overflow-y-auto rounded-xl border border-red-200 bg-red-50 p-3 text-left text-xs text-red-700">
                {result.errors.slice(0, 20).map((e) => (
                  <div key={e.row}>Fila {e.row}: {e.message}</div>
                ))}
              </div>
            )}
            <div className="flex justify-center gap-2">
              <Button outlined label="Importar otro archivo" icon="pi pi-replay" onClick={reset} />
              <Button label="Cerrar" icon="pi pi-check" onClick={close} />
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
