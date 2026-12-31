"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Column, DataTable, Tag } from "@/lib/primereact";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { togglePackageActive, deletePackage } from "./actions";

export type PackageRow = {
  id: string;
  name: string;
  description: string | null;
  priceCents: number;
  originalPriceCents: number | null;
  priceLabel: string;
  isPromotion: boolean;
  promoLabel: string | null;
  promoStart: string | null;
  promoEnd: string | null;
  isActive: boolean;
  itemCount: number;
  itemLabels: string;
  activeLabel: string;
};

const EXCEL_COLS: ExcelColumn[] = [
  { key: "name", header: "Nombre" },
  { key: "priceLabel", header: "Precio" },
  { key: "itemCount", header: "Ítems" },
  { key: "itemLabels", header: "Contenido" },
  { key: "activeLabel", header: "Estado" },
];

export function PackagesTable({ rows }: { rows: PackageRow[] }) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();

  function handleToggle(id: string, current: boolean) {
    startTransition(async () => {
      await togglePackageActive(id, !current);
    });
  }

  function handleDelete(id: string) {
    if (!confirm("¿Eliminar este paquete? No se puede deshacer.")) return;
    startTransition(async () => {
      await deletePackage(id);
    });
  }

  return (
    <>
      <TableToolbar
        exportData={rows}
        columns={EXCEL_COLS}
        exportFileName="paquetes"
        globalFilter={globalFilter}
        onGlobalFilterChange={setGlobalFilter}
      />
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="No hay paquetes para mostrar"
        className="vs-table"
        tableStyle={{ minWidth: "52rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["name", "priceLabel", "itemLabels", "activeLabel", "promoLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column
          field="name" sortable
          header="Nombre"
          body={(r: PackageRow) => (
            <div>
              <p className="m-0 font-medium">{r.name}</p>
              {r.isPromotion && r.promoLabel && (
                <Tag value={r.promoLabel} severity="warning" className="mt-1 text-xs" />
              )}
            </div>
          )}
        />
        <Column field="priceLabel" sortable header="Precio" />
        <Column
          field="itemLabels" sortable
          header="Contenido"
          body={(r: PackageRow) => (
            <span className="text-sm text-muted-foreground line-clamp-2 max-w-xs">{r.itemLabels || "—"}</span>
          )}
        />
        <Column
          header="Estado"
          body={(r: PackageRow) => (
            <Tag
              value={r.isActive ? "Activo" : "Inactivo"}
              severity={r.isActive ? "success" : "secondary"}
            />
          )}
        />
        <Column
          header="Acciones"
          body={(r: PackageRow) => (
            <div className="flex gap-1 flex-wrap">
              <Button
                icon="pi pi-pencil"
                size="small"
                text
                tooltip="Editar"
                onClick={() => router.push(`/packages/${r.id}/edit`)}
              />
              <Button
                icon={r.isActive ? "pi pi-eye-slash" : "pi pi-eye"}
                size="small"
                text
                severity={r.isActive ? "secondary" : "success"}
                tooltip={r.isActive ? "Desactivar" : "Activar"}
                loading={pending}
                onClick={() => handleToggle(r.id, r.isActive)}
              />
              <Button
                icon="pi pi-trash"
                size="small"
                text
                severity="danger"
                tooltip="Eliminar"
                onClick={() => handleDelete(r.id)}
              />
            </div>
          )}
        />
      </DataTable>
    </>
  );
}
