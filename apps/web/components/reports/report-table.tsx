"use client";

import { useState } from "react";
import { Column, DataTable } from "@/lib/primereact";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";

/**
 * Tabla genérica de reportes: recibe filas planas (todo formateado en el
 * servidor) + columnas, y resuelve búsqueda global y export a Excel.
 */
export function ReportTable({
  rows,
  columns,
  fileName,
  emptyMessage = "Sin datos para el periodo seleccionado",
}: {
  rows: Record<string, string | number>[];
  columns: ExcelColumn[];
  fileName: string;
  emptyMessage?: string;
}) {
  const [globalFilter, setGlobalFilter] = useState("");

  return (
    <>
      <TableToolbar
        exportData={rows}
        columns={columns}
        exportFileName={fileName}
        globalFilter={globalFilter}
        onGlobalFilterChange={setGlobalFilter}
      />
      <DataTable
        value={rows}
        size="small"
        responsiveLayout="scroll"
        emptyMessage={emptyMessage}
        className="vs-table"
        globalFilter={globalFilter}
        globalFilterFields={columns.map((c) => c.key)}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
      >
        {columns.map((c) => (
          <Column key={c.key} field={c.key} header={c.header} sortable />
        ))}
      </DataTable>
    </>
  );
}
