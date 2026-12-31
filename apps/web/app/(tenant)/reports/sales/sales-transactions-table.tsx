"use client";

import { useState } from "react";
import { Column, DataTable } from "@/lib/primereact";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";

export type TxItem = {
  nombre: string;
  tipo: string;
  cantidad: number;
  totalLabel: string;
};

export type TxRow = {
  _key: string;
  fecha: string;
  cliente: string;
  tipo: string;
  sede: string;
  subtotal: string;
  impuestos: string;
  total: string;
  items: TxItem[];
};

const EXPORT_COLS: ExcelColumn[] = [
  { key: "fecha", header: "Fecha" },
  { key: "cliente", header: "Cliente" },
  { key: "tipo", header: "Tipo" },
  { key: "sede", header: "Sede" },
  { key: "subtotal", header: "Subtotal" },
  { key: "impuestos", header: "Impuestos" },
  { key: "total", header: "Total" },
];

/**
 * Tabla de transacciones con fila desplegable: al expandir muestra los
 * servicios/productos de esa venta (o el abono + productos del paquete). Solo
 * una fila abierta a la vez.
 */
export function SalesTransactionsTable({ rows }: { rows: TxRow[] }) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const onRowToggle = (e: { data: Record<string, boolean> }) => {
    const newKeys = Object.keys(e.data);
    const oldKeys = Object.keys(expandedRows);
    if (newKeys.length > oldKeys.length) {
      const added = newKeys.filter((k) => !oldKeys.includes(k));
      setExpandedRows(added.length > 0 ? { [added[0]!]: true } : {});
    } else {
      setExpandedRows(e.data);
    }
  };

  const rowExpansion = (row: TxRow) => (
    <div className="px-4 py-3 bg-muted/20">
      {row.items.length === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">Sin detalle de ítems.</p>
      ) : (
        <table className="w-full max-w-2xl text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase text-muted-foreground">
              <th className="pb-1.5 text-left font-medium">Ítem</th>
              <th className="pb-1.5 text-left font-medium">Tipo</th>
              <th className="pb-1.5 text-center font-medium">Cant.</th>
              <th className="pb-1.5 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody>
            {row.items.map((it, i) => (
              <tr key={i} className="border-b border-border/40 last:border-0">
                <td className="py-1.5">{it.nombre}</td>
                <td className="py-1.5 text-color-secondary">{it.tipo}</td>
                <td className="py-1.5 text-center tabular-nums">{it.cantidad}</td>
                <td className="py-1.5 text-right tabular-nums">{it.totalLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  return (
    <>
      <TableToolbar
        exportData={rows.map(({ items: _items, _key, ...rest }) => rest)}
        columns={EXPORT_COLS}
        exportFileName="reporte-ventas"
        globalFilter={globalFilter}
        onGlobalFilterChange={setGlobalFilter}
      />
      <DataTable
        value={rows}
        dataKey="_key"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="Sin datos para el periodo seleccionado"
        className="vs-table"
        globalFilter={globalFilter}
        globalFilterFields={["fecha", "cliente", "tipo", "sede", "total"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        expandedRows={expandedRows}
        onRowToggle={onRowToggle}
        rowExpansionTemplate={rowExpansion}
      >
        <Column expander style={{ width: "3rem" }} />
        <Column field="fecha" header="Fecha" sortable />
        <Column field="cliente" header="Cliente" sortable />
        <Column field="tipo" header="Tipo" sortable />
        <Column field="sede" header="Sede" sortable />
        <Column field="subtotal" header="Subtotal" sortable />
        <Column field="impuestos" header="Impuestos" sortable />
        <Column field="total" header="Total" sortable />
      </DataTable>
    </>
  );
}
