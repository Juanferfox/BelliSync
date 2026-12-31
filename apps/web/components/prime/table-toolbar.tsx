"use client";

import { useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, IconField, InputIcon, InputText } from "@/lib/primereact";
import * as XLSX from "xlsx";
import { usePlanFeature } from "@/components/plan-features-provider";

export type ExcelColumn = {
  key: string;
  header: string;
};

type Props = {
  exportData?: Record<string, unknown>[];
  columns?: ExcelColumn[];
  exportFileName?: string;
  onImport?: (rows: Record<string, unknown>[]) => void | Promise<void>;
  children?: React.ReactNode;
  globalFilter?: string;
  onGlobalFilterChange?: (value: string) => void;
};

export function TableToolbar({
  exportData,
  columns,
  exportFileName = "export",
  onImport,
  children,
  globalFilter,
  onGlobalFilterChange,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  // Exportar/importar Excel es feature del plan Plus en adelante.
  const canExcel = usePlanFeature("excel_export");

  const handleExport = () => {
    if (!exportData || !columns) return;
    const header = columns.map((c) => c.header);
    const rows = exportData.map((row) => columns.map((c) => row[c.key] ?? ""));

    const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);

    const range = XLSX.utils.decode_range(ws["!ref"] ?? "A1");
    for (let col = range.s.c; col <= range.e.c; col++) {
      const cellAddress = XLSX.utils.encode_cell({ r: 0, c: col });
      if (!ws[cellAddress]) continue;
      ws[cellAddress].s = { font: { bold: true } };
    }

    ws["!cols"] = columns.map((c) => {
      const maxLen = Math.max(
        c.header.length,
        ...exportData.map((row) => String(row[c.key] ?? "").length),
      );
      return { wch: Math.min(maxLen + 2, 50) };
    });

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Datos");
    XLSX.writeFile(wb, `${exportFileName}.xlsx`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!onImport) return;
    const file = e.target.files?.[0];
    if (!file) return;

    const buffer = await file.arrayBuffer();
    const wb = XLSX.read(buffer, { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]!]!;
    const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: "" });

    const headerToKey: Record<string, string> = {};
    for (const col of columns ?? []) {
      headerToKey[col.header.toLowerCase().trim()] = col.key;
    }

    const mapped = raw.map((row) => {
      const out: Record<string, unknown> = {};
      for (const [rawHeader, val] of Object.entries(row)) {
        const key = headerToKey[rawHeader.toLowerCase().trim()];
        if (key) out[key] = val;
      }
      return out;
    });

    await onImport(mapped);
    e.target.value = "";
  };

  const refresh = () => {
    startRefresh(() => router.refresh());
  };

  return (
    <div className="m-3 flex flex-wrap items-center gap-2">
      {onGlobalFilterChange !== undefined && (
        <IconField iconPosition="left" className="flex-1 min-w-[180px] max-w-xs">
          <InputIcon className="pi pi-search" />
          <InputText
            value={globalFilter ?? ""}
            onChange={(e) => onGlobalFilterChange(e.target.value)}
            placeholder="Buscar..."
            className="w-full"
            size="small"
          />
        </IconField>
      )}

      <div className="ml-auto flex flex-wrap items-center gap-2">
        <Button
          icon="pi pi-refresh"
          label="Actualizar"
          outlined
          size="small"
          loading={refreshing}
          disabled={refreshing}
          onClick={refresh}
          aria-label="Actualizar datos de la tabla"
        />
        {exportData && columns && canExcel && (
          <Button
            icon="pi pi-file-excel"
            label="Exportar Excel"
            outlined
            size="small"
            severity="success"
            onClick={handleExport}
            className="text-green-700 border-green-600"
          />
        )}

        {onImport && canExcel && (
          <>
            <Button
              icon="pi pi-upload"
              label="Importar Excel"
              outlined
              size="small"
              onClick={() => fileInputRef.current?.click()}
            />
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleImportFile}
            />
          </>
        )}

        {children}
      </div>
    </div>
  );
}
