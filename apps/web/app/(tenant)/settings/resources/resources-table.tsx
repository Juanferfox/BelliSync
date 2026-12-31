"use client";

import { useState } from "react";
import { Button, Column, DataTable } from "@/lib/primereact";
import { deleteResource } from "./actions";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { EditResourceDialog, type ResourceEditRow } from "./edit-resource-dialog";

type Row = ResourceEditRow & {
  activeLabel: string;
};

const EXCEL_COLS: ExcelColumn[] = [
  { key: "name", header: "Nombre" },
  { key: "type", header: "Tipo" },
  { key: "activeLabel", header: "Estado" },
];

export function ResourcesTable({
  rows,
  labels,
}: {
  rows: Row[];
  labels: {
    name: string;
    type: string;
    active: string;
    actions: string;
    edit: string;
    delete: string;
    editTitle: string;
    fieldName: string;
    fieldType: string;
    fieldActive: string;
    save: string;
    cancel: string;
  };
}) {
  const [editing, setEditing] = useState<ResourceEditRow | null>(null);
  const [globalFilter, setGlobalFilter] = useState("");

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="recursos" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="No hay registros para mostrar"
        tableStyle={{ minWidth: "50rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["name", "type", "activeLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="name" sortable header={labels.name} />
        <Column field="type" sortable header={labels.type} />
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
                onConfirm={() => deleteResource(r.id)}
                label={labels.delete}
              />
            </div>
          )}
          style={{ width: "18rem" }}
        />
      </DataTable>

      {editing && (
        <EditResourceDialog
          row={editing}
          open={!!editing}
          onClose={() => setEditing(null)}
          labels={{
            title: labels.editTitle,
            name: labels.fieldName,
            type: labels.fieldType,
            active: labels.fieldActive,
            save: labels.save,
            cancel: labels.cancel,
          }}
        />
      )}
    </>
  );
}
