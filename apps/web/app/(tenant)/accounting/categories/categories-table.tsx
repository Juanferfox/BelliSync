"use client";

import { useState } from "react";
import { Button, Column, DataTable } from "@/lib/primereact";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { deleteCategory } from "./actions";
import { EditCategoryDialog, type CategoryEditRow } from "./edit-category-dialog";

type Row = CategoryEditRow & {
  deductibleLabel: string;
};

export function CategoriesTable({
  rows,
  labels,
}: {
  rows: Row[];
  labels: { name: string; deductible: string; empty: string };
}) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [editing, setEditing] = useState<CategoryEditRow | null>(null);

  const EXCEL_COLS: ExcelColumn[] = [
    { key: "name", header: labels.name },
    { key: "deductibleLabel", header: labels.deductible },
  ];

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="categorias" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage={labels.empty}
        tableStyle={{ minWidth: "40rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["name", "deductibleLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="name" sortable header={labels.name} />
        <Column field="deductibleLabel" sortable header={labels.deductible} />
        <Column
          header="Acciones"
          body={(r: Row) => (
            <div className="flex gap-1">
              <Button
                outlined
                size="small"
                icon="pi pi-pencil"
                label="Editar"
                onClick={() => setEditing(r)}
              />
              <ConfirmDeleteButton
                onConfirm={() => deleteCategory(r.id)}
                message="¿Eliminar esta categoría? Esta acción no se puede deshacer."
              />
            </div>
          )}
          style={{ width: "14rem" }}
        />
      </DataTable>

      {editing && (
        <EditCategoryDialog row={editing} open={!!editing} onClose={() => setEditing(null)} />
      )}
    </>
  );
}
