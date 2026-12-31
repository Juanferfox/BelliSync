"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button, Column, DataTable } from "@/lib/primereact";
import {
  deleteStaff,
  startStaffGoogleCalendarConnect,
  disconnectStaffGoogleCalendar,
} from "./actions";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { EditStaffDialog, type StaffEditRow } from "./edit-staff-dialog";

type Row = {
  id: string;
  name: string;
  email: string;
  phone: string;
  activeLabel: string;
  servicesLabel: string;
  google: { connected: boolean; email: string | null; syncEnabled: boolean };
  // Datos crudos para el modal de edición:
  _raw: StaffEditRow;
};

const EXCEL_COLS: ExcelColumn[] = [
  { key: "name", header: "Nombre" },
  { key: "email", header: "Email" },
  { key: "phone", header: "Teléfono" },
  { key: "servicesLabel", header: "Servicios" },
  { key: "activeLabel", header: "Estado" },
];

export function StaffTable({
  rows,
  services,
  locations,
  labels,
}: {
  rows: Row[];
  services: { label: string; value: string }[];
  locations: { label: string; value: string }[];
  labels: {
    name: string;
    email: string;
    phone: string;
    active: string;
    services: string;
    actions: string;
    schedule: string;
    edit: string;
    delete: string;
    google: string;
    googleConnect: string;
    googleDisconnect: string;
    googleReconnect: string;
    editTitle: string;
    fieldName: string;
    fieldEmail: string;
    fieldPhone: string;
    fieldLocation: string;
    fieldLocationPlaceholder: string;
    fieldServices: string;
    fieldServicesPlaceholder: string;
    fieldActive: string;
    save: string;
    cancel: string;
  };
}) {
  const [editing, setEditing] = useState<StaffEditRow | null>(null);
  const [globalFilter, setGlobalFilter] = useState("");
  const [googlePending, startGoogle] = useTransition();

  const handleGoogleConnect = (staffId: string) => {
    startGoogle(async () => {
      // La acción redirige a Google; si devuelve error, lo mostramos simple.
      const result = await startStaffGoogleCalendarConnect(staffId);
      if (result && "error" in result) alert(result.error);
    });
  };

  const handleGoogleDisconnect = (staffId: string) => {
    if (!confirm("¿Desconectar Google Calendar de este profesional?")) return;
    startGoogle(async () => {
      await disconnectStaffGoogleCalendar(staffId);
    });
  };

  const googleBody = (r: Row) => {
    if (!r.google.connected) {
      return (
        <Button
          outlined
          size="small"
          icon="pi pi-google"
          label={labels.googleConnect}
          loading={googlePending}
          onClick={() => handleGoogleConnect(r.id)}
        />
      );
    }
    return (
      <div className="flex items-center gap-2">
        <span
          className={`inline-block size-2 shrink-0 rounded-full ${
            r.google.syncEnabled ? "bg-green-500" : "bg-yellow-500"
          }`}
        />
        <span className="max-w-[11rem] truncate text-xs text-color-secondary">
          {r.google.email}
        </span>
        {!r.google.syncEnabled && (
          <Button
            text
            size="small"
            icon="pi pi-refresh"
            label={labels.googleReconnect}
            loading={googlePending}
            onClick={() => handleGoogleConnect(r.id)}
          />
        )}
        <Button
          text
          severity="danger"
          size="small"
          icon="pi pi-times"
          tooltip={labels.googleDisconnect}
          loading={googlePending}
          onClick={() => handleGoogleDisconnect(r.id)}
          aria-label={labels.googleDisconnect}
        />
      </div>
    );
  };

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="staff" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="No hay registros para mostrar"
        tableStyle={{ minWidth: "60rem" }}
        className="vs-table"
        globalFilter={globalFilter}
        globalFilterFields={["name", "email", "phone", "activeLabel", "servicesLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="name" sortable header={labels.name} />
        <Column field="email" sortable header={labels.email} />
        <Column field="phone" sortable header={labels.phone} />
        <Column
          header={labels.services}
          body={(r: Row) => (
            <span className="text-sm text-color-secondary">{r.servicesLabel}</span>
          )}
        />
        <Column field="activeLabel" sortable header={labels.active} />
        <Column header={labels.google} body={googleBody} />
        <Column
          header={labels.actions}
          body={(r: Row) => (
            <div className="flex gap-1">
              <Button
                outlined
                size="small"
                icon="pi pi-pencil"
                label={labels.edit}
                onClick={() => setEditing(r._raw)}
              />
              <Link href={`/settings/staff/${r.id}/availability`}>
                <Button outlined size="small" icon="pi pi-clock" label={labels.schedule} />
              </Link>
              <ConfirmDeleteButton
                onConfirm={() => deleteStaff(r.id)}
                label={labels.delete}
              />
            </div>
          )}
          style={{ width: "26rem" }}
        />
      </DataTable>

      {editing && (
        <EditStaffDialog
          row={editing}
          open={!!editing}
          onClose={() => setEditing(null)}
          services={services}
          locations={locations}
          labels={{
            title: labels.editTitle,
            name: labels.fieldName,
            email: labels.fieldEmail,
            phone: labels.fieldPhone,
            location: labels.fieldLocation,
            locationPlaceholder: labels.fieldLocationPlaceholder,
            services: labels.fieldServices,
            servicesPlaceholder: labels.fieldServicesPlaceholder,
            active: labels.fieldActive,
            save: labels.save,
            cancel: labels.cancel,
          }}
        />
      )}
    </>
  );
}
