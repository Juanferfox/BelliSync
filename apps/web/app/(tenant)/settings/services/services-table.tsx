"use client";

import { useState } from "react";
import { Button, Column, DataTable } from "@/lib/primereact";
import { deleteService } from "./actions";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { EditServiceDialog, type ServiceEditRow } from "./edit-service-dialog";
import type { CategoryRow } from "./category-manager";

type Row = ServiceEditRow & {
  durationLabel: string;
  categoryLabel: string;
  priceLabel: string;
  costLabel: string;
  commissionLabel: string;
  activeLabel: string;
};

const EXCEL_COLS: ExcelColumn[] = [
  { key: "name", header: "Nombre" },
  { key: "categoryLabel", header: "Categoría" },
  { key: "durationLabel", header: "Duración" },
  { key: "priceLabel", header: "Precio" },
  { key: "costLabel", header: "Costo" },
  { key: "commissionLabel", header: "Comisión" },
  { key: "activeLabel", header: "Estado" },
];

export function ServicesTable({
  rows,
  categories,
  labels,
}: {
  rows: Row[];
  categories: CategoryRow[];
  labels: {
    category: string;
    name: string;
    duration: string;
    price: string;
    cost: string;
    commission: string;
    active: string;
    actions: string;
    edit: string;
    delete: string;
    editTitle: string;
    fieldName: string;
    fieldDescription: string;
    fieldDuration: string;
    fieldPrice: string;
    fieldCost: string;
    fieldCommission: string;
    fieldActive: string;
    save: string;
    cancel: string;
  };
}) {
  const [editing, setEditing] = useState<ServiceEditRow | null>(null);
  const [globalFilter, setGlobalFilter] = useState("");

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="servicios" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="No hay registros para mostrar"
        className="vs-table"
        tableStyle={{ minWidth: "60rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["name", "categoryLabel", "durationLabel", "priceLabel", "costLabel", "commissionLabel", "activeLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="name" sortable header={labels.name} />
        <Column field="categoryLabel" sortable header={labels.category} />
        <Column field="durationLabel" sortable header={labels.duration} />
        <Column field="priceLabel" sortable header={labels.price} />
        <Column field="costLabel" sortable header={labels.cost} />
        <Column field="commissionLabel" sortable header={labels.commission} />
        <Column field="activeLabel" sortable header={labels.active} />
        <Column
          header={labels.actions}
          body={(r: Row) => (
            <div className="flex gap-1">
              <Button
                outlined
                size="small"
                icon="pi pi-pencil"
                label={labels.edit}
                onClick={() => setEditing(r)}
              />
              <ConfirmDeleteButton
                onConfirm={() => deleteService(r.id)}
                label={labels.delete}
              />
            </div>
          )}
          style={{ width: "18rem" }}
        />
      </DataTable>

      {editing && (
        <EditServiceDialog
          row={editing}
          categories={categories}
          open={!!editing}
          onClose={() => setEditing(null)}
          labels={{
            title: labels.editTitle,
            name: labels.fieldName,
            category: labels.category,
            description: labels.fieldDescription,
            duration: labels.fieldDuration,
            price: labels.fieldPrice,
            cost: labels.fieldCost,
            commission: labels.fieldCommission,
            active: labels.fieldActive,
            save: labels.save,
            cancel: labels.cancel,
          }}
        />
      )}
    </>
  );
}
