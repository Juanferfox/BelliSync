"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Column, DataTable } from "@/lib/primereact";
import { deleteClient, importClients } from "./actions";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { ImportWizard } from "@/components/prime/import-wizard";
import { usePlanFeature } from "@/components/plan-features-provider";
import type { ImportConfig } from "@/lib/import/types";
import { EditClientDialog, type ClientEditRow } from "./edit-client-dialog";
import { formatPhoneDisplay } from "@/lib/countries";
import { calcAgeLabel } from "@/lib/date-utils";

const CLIENTS_IMPORT: ImportConfig = {
  entityLabel: "clientes",
  templateName: "clientes",
  fields: [
    { key: "name", label: "Nombre", required: true, example: "María Gómez" },
    { key: "documentId", label: "N° Documento", example: "1012345678" },
    { key: "email", label: "Email", example: "maria@correo.com" },
    { key: "phone", label: "Teléfono", example: "3001234567" },
    { key: "dob", label: "Fecha nacimiento", example: "1990-05-20", hint: "Formato AAAA-MM-DD" },
    { key: "city", label: "Ciudad", example: "Medellín" },
    { key: "address", label: "Dirección", example: "Calle 10 #20-30" },
    { key: "tags", label: "Etiquetas", example: "vip, recurrente", hint: "Separadas por coma" },
    { key: "notes", label: "Notas", example: "Alergia al látex" },
  ],
  onImport: importClients,
};

type Row = {
  id: string;
  name: string;
  email: string;
  phone: string;
  tagsLabel: string;
  documentId: string;
  country: string;
  city: string;
  department: string;
  dob: string | null;
  _raw: ClientEditRow;
};

const EXCEL_COLS: ExcelColumn[] = [
  { key: "documentId", header: "N° Documento" },
  { key: "name", header: "Nombre" },
  { key: "email", header: "Email" },
  { key: "phone", header: "Teléfono" },
  { key: "ageLabel", header: "Edad" },
];

const FILTER_FIELDS = [
  "name", "email", "phone", "documentId",
];

export function ClientsTable({
  rows,
  labels,
}: {
  rows: Row[];
  labels: {
    name: string;
    email: string;
    phone: string;
    tags: string;
    actions: string;
    view: string;
    edit: string;
    delete: string;
    editTitle: string;
    fieldName: string;
    fieldEmail: string;
    fieldPhone: string;
    fieldTags: string;
    fieldNotes: string;
    save: string;
    cancel: string;
  };
}) {
  const [editing, setEditing] = useState<ClientEditRow | null>(null);
  const [globalFilter, setGlobalFilter] = useState("");
  const [showImport, setShowImport] = useState(false);
  const canImport = usePlanFeature("excel_import");
  const router = useRouter();

  return (
    <>
      <TableToolbar
        exportData={rows}
        columns={EXCEL_COLS}
        exportFileName="clientes"
        globalFilter={globalFilter}
        onGlobalFilterChange={setGlobalFilter}
      >
        {canImport && (
          <Button
            icon="pi pi-upload"
            label="Importar Excel"
            outlined
            size="small"
            onClick={() => setShowImport(true)}
          />
        )}
      </TableToolbar>

      {canImport && (
        <ImportWizard
          config={CLIENTS_IMPORT}
          open={showImport}
          onClose={() => setShowImport(false)}
          onDone={() => router.refresh()}
        />
      )}
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="No hay registros para mostrar"
        className="vs-table"
        tableStyle={{ minWidth: "48rem" }}
        globalFilter={globalFilter}
        globalFilterFields={FILTER_FIELDS}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="documentId" sortable header="N° Doc." headerClassName="font-semibold" style={{ width: "8rem" }} />
        <Column field="name" sortable header={labels.name} headerClassName="font-semibold" />
        <Column field="email" sortable header={labels.email} />
        <Column
          header={labels.phone}
          body={(r: Row) => (
            <span className="text-xs">
              {r.phone !== "-" ? formatPhoneDisplay(r.phone, r.country) : "—"}
            </span>
          )}
          style={{ width: "10rem" }}
        />
        <Column
          header="Edad"
          body={(r: Row) => calcAgeLabel(r.dob)}
          style={{ width: "5rem" }}
        />
        <Column
          header={labels.actions}
          body={(r: Row) => (
            <div className="flex gap-1">
              <Link href={`/clients/${r.id}`}>
                <Button outlined size="small" icon="pi pi-eye" label={labels.view} />
              </Link>
              <Button
                outlined
                size="small"
                icon="pi pi-pencil"
                label={labels.edit}
                onClick={() => setEditing(r._raw)}
              />
              <ConfirmDeleteButton onConfirm={() => deleteClient(r.id)} label={labels.delete} />
            </div>
          )}
          style={{ width: "20rem" }}
        />
      </DataTable>

      {editing && (
        <EditClientDialog
          row={editing}
          open={!!editing}
          onClose={() => setEditing(null)}
          labels={{
            title: labels.editTitle,
            name: labels.fieldName,
            email: labels.fieldEmail,
            phone: labels.fieldPhone,
            tags: labels.fieldTags,
            notes: labels.fieldNotes,
            save: labels.save,
            cancel: labels.cancel,
          }}
        />
      )}
    </>
  );
}
