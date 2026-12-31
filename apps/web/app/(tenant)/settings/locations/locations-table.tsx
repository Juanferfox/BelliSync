"use client";

import { useState } from "react";
import { Button, Column, DataTable } from "@/lib/primereact";
import { deleteLocation } from "./actions";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { EditLocationDialog, type LocationEditRow } from "./edit-location-dialog";

type Row = LocationEditRow & {
  cityLabel: string;
  phoneLabel: string;
  activeLabel: string;
};

const EXCEL_COLS: ExcelColumn[] = [
  { key: "name", header: "Nombre" },
  { key: "cityLabel", header: "Ciudad" },
  { key: "phoneLabel", header: "Teléfono" },
  { key: "activeLabel", header: "Estado" },
];

export function LocationsTable({
  rows,
  labels,
}: {
  rows: Row[];
  labels: {
    name: string;
    city: string;
    phone: string;
    active: string;
    actions: string;
    edit: string;
    delete: string;
    editTitle: string;
    fieldName: string;
    fieldAddress: string;
    fieldCity: string;
    fieldPhone: string;
    fieldTimezone: string;
    fieldActive: string;
    save: string;
    cancel: string;
  };
}) {
  const [editing, setEditing] = useState<LocationEditRow | null>(null);
  const [globalFilter, setGlobalFilter] = useState("");

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="sedes" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="No hay registros para mostrar"
        className="vs-table"
        tableStyle={{ minWidth: "50rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["name", "cityLabel", "phoneLabel", "activeLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="name" sortable header={labels.name} />
        <Column field="cityLabel" sortable header={labels.city} />
        <Column field="phoneLabel" sortable header={labels.phone} />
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
                onConfirm={() => deleteLocation(r.id)}
                label={labels.delete}
              />
            </div>
          )}
          style={{ width: "18rem" }}
        />
      </DataTable>

      {editing && (
        <EditLocationDialog
          row={editing}
          open={!!editing}
          onClose={() => setEditing(null)}
          labels={{
            title: labels.editTitle,
            name: labels.fieldName,
            address: labels.fieldAddress,
            city: labels.fieldCity,
            phone: labels.fieldPhone,
            timezone: labels.fieldTimezone,
            active: labels.fieldActive,
            save: labels.save,
            cancel: labels.cancel,
          }}
        />
      )}
    </>
  );
}
