"use client";

import { useState } from "react";
import { Button, Column, DataTable } from "@/lib/primereact";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { ConfirmDeleteDoubleButton } from "@/components/prime/confirm-delete-double-button";
import { deleteOrder } from "../actions";
import { EditSaleDialog, type SaleEditRow } from "./edit-sale-dialog";
import { BackdatedSaleDialog } from "./backdated-sale-dialog";

type Catalog = { id: string; name: string; priceCents: number };

type Row = {
  id: string;
  rowType: "sale" | "abono_paquete" | "producto_paquete";
  orderLabel: string;
  totalLabel: string;
  closedAtLabel: string;
  sortAt: number;
  methodLabel: string;
  date: string; // YYYY-MM-DD
  method: string;
  clientName: string | null;
  items: { name: string; totalLabel: string }[];
};

export function CierreTable({
  rows,
  labels,
  canManage,
  locations,
  clients,
  services,
  products,
  defaultLocationId,
}: {
  rows: Row[];
  labels: { order: string; total: string; closedAt: string; empty: string };
  canManage: boolean;
  locations: { label: string; value: string }[];
  clients: { label: string; value: string }[];
  services: Catalog[];
  products: Catalog[];
  defaultLocationId?: string;
}) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [editing, setEditing] = useState<SaleEditRow | null>(null);
  const [showBackdated, setShowBackdated] = useState(false);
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

  const rowExpansionTemplate = (row: Row) => (
    <div className="px-4 py-3 bg-muted/20">
      {row.clientName && (
        <p className="m-0 mb-2 text-sm font-semibold text-foreground">
          Cliente: {row.clientName}
        </p>
      )}
      {row.items.length === 0 ? (
        <p className="m-0 text-sm text-muted-foreground">Sin detalle de artículos.</p>
      ) : (
        <table className="w-full max-w-md text-sm">
          <thead>
            <tr className="border-b border-border text-xs uppercase text-muted-foreground">
              <th className="pb-1.5 text-left font-medium">Artículo</th>
              <th className="pb-1.5 text-right font-medium">Valor</th>
            </tr>
          </thead>
          <tbody>
            {row.items.map((item, i) => (
              <tr key={i} className="border-b border-border/40 last:border-0">
                <td className="py-1.5 pr-4 whitespace-normal">{item.name}</td>
                <td className="py-1.5 text-right tabular-nums whitespace-nowrap">{item.totalLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );

  const EXCEL_COLS: ExcelColumn[] = [
    { key: "orderLabel", header: labels.order },
    { key: "totalLabel", header: labels.total },
    { key: "methodLabel", header: "Método" },
    { key: "closedAtLabel", header: labels.closedAt },
  ];

  return (
    <>
      {canManage && (
        <div className="flex justify-end px-3 pt-3">
          <Button
            icon="pi pi-plus"
            label="Registrar venta pasada"
            size="small"
            onClick={() => setShowBackdated(true)}
          />
        </div>
      )}

      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="cierre" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage={labels.empty}
        tableStyle={{ minWidth: "50rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["orderLabel", "totalLabel", "methodLabel", "closedAtLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
        expandedRows={expandedRows}
        onRowToggle={onRowToggle}
        rowExpansionTemplate={rowExpansionTemplate}
      >
        <Column expander style={{ width: "3rem" }} />
        <Column
          header={labels.order}
          body={(r: Row) => (
            <span className="flex items-center gap-1.5">
              {r.rowType === "abono_paquete" && (
                <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                  Abono
                </span>
              )}
              <span className="font-mono text-xs">{r.orderLabel}</span>
            </span>
          )}
        />
        <Column field="totalLabel" sortable header={labels.total} />
        <Column
          header="Método"
          body={(r: Row) => <span className="capitalize">{r.methodLabel}</span>}
        />
        <Column field="closedAtLabel" sortField="sortAt" sortable header={labels.closedAt} className="text-xs" />
        {canManage && (
          <Column
            header="Acciones"
            style={{ width: "12rem" }}
            body={(r: Row) => r.rowType !== "sale" ? null : (
              <div className="flex items-center gap-1">
                <Button
                  outlined
                  size="small"
                  icon="pi pi-pencil"
                  aria-label="Editar venta"
                  onClick={() => setEditing({ id: r.id, date: r.date, method: r.method })}
                />
                <a
                  href={`/api/pos/receipt/${r.id}`}
                  download
                  className="inline-flex no-underline"
                >
                  <Button
                    outlined
                    size="small"
                    type="button"
                    icon="pi pi-download"
                    aria-label="Descargar recibo PDF"
                    tooltip="Descargar recibo PDF"
                  />
                </a>
                <ConfirmDeleteDoubleButton
                  iconOnly
                  onConfirm={() => deleteOrder(r.id)}
                  header="Eliminar venta"
                  message="Vas a eliminar esta venta de forma permanente. Se devolverá al inventario el stock de los productos y se afectarán los reportes de caja y ventas."
                  confirmText="Sí, confirmo que deseo eliminar esta venta de forma permanente."
                  confirmLabel="Eliminar venta"
                />
              </div>
            )}
          />
        )}
      </DataTable>

      {editing && (
        <EditSaleDialog row={editing} open={!!editing} onClose={() => setEditing(null)} />
      )}

      {canManage && (
        <BackdatedSaleDialog
          open={showBackdated}
          onClose={() => setShowBackdated(false)}
          locations={locations}
          clients={clients}
          services={services}
          products={products}
          defaultLocationId={defaultLocationId}
        />
      )}
    </>
  );
}
