"use client";

import { useState } from "react";
import { Button, Column, DataTable } from "@/lib/primereact";
import { deleteSupplier } from "./actions";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { EditSupplierDialog, type SupplierEditRow } from "./edit-supplier-dialog";

type Row = {
  id: string;
  name: string;
  nit: string;
  email: string;
  raw: SupplierEditRow;
};

export function SuppliersTable({
  rows,
  labels,
}: {
  rows: Row[];
  labels: { name: string; nit: string; email: string; delete: string; empty: string };
}) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [editing, setEditing] = useState<SupplierEditRow | null>(null);

  const EXCEL_COLS: ExcelColumn[] = [
    { key: "name", header: labels.name },
    { key: "nit", header: labels.nit },
    { key: "email", header: labels.email },
  ];

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="proveedores" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage={labels.empty}
        tableStyle={{ minWidth: "50rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["name", "nit", "email"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="name" sortable header={labels.name} />
        <Column
          header={labels.nit}
          body={(r: Row) => <span className="font-mono text-xs">{r.nit}</span>}
        />
        <Column field="email" sortable header={labels.email} />
        <Column
          header=""
          body={(r: Row) => (
            <div className="flex gap-1">
              <Button
                outlined
                size="small"
                icon="pi pi-pencil"
                label="Editar"
                onClick={() => setEditing(r.raw)}
              />
              <ConfirmDeleteButton
                onConfirm={() => deleteSupplier(r.id)}
                label={labels.delete}
              />
            </div>
          )}
          style={{ width: "16rem" }}
        />
      </DataTable>

      {editing && (
        <EditSupplierDialog row={editing} open={!!editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
