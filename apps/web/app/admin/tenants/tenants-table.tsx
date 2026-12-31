"use client";

import { useState } from "react";
import {
  Column,
  DataTable,
  Tag,
  Button,
  Dialog,
  Dropdown,
  InputNumber,
  InputText,
} from "@/lib/primereact";
import { grantSubscription, revokeSubscription, deleteTenant } from "./actions";
import { TableToolbar } from "@/components/prime/table-toolbar";

type TenantRow = {
  id: string;
  slug: string;
  name: string;
  status: string;
  subPlan: string | null;
  subStatus: string | null;
  periodEndLabel: string | null;
  createdAtLabel: string;
};

const PLAN_OPTIONS = [
  { label: "Starter", value: "starter" },
  { label: "Plus", value: "plus" },
  { label: "Extra", value: "extra" },
];

function subSeverity(status: string | null): "success" | "warning" | "danger" | "info" {
  switch (status) {
    case "active":
      return "success";
    case "trialing":
      return "info";
    case "cancelled":
      return "danger";
    default:
      return "warning";
  }
}

export function TenantsTable({ rows }: { rows: TenantRow[] }) {
  const [manageTarget, setManageTarget] = useState<TenantRow | null>(null);
  const [plan, setPlan] = useState<string>("plus");
  const [months, setMonths] = useState<number>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [globalFilter, setGlobalFilter] = useState("");

  // Estado del borrado
  const [deleteTarget, setDeleteTarget] = useState<TenantRow | null>(null);
  const [confirmSlug, setConfirmSlug] = useState("");
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openDelete = (row: TenantRow) => {
    setDeleteTarget(row);
    setConfirmSlug("");
    setDeleteError(null);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setDeleteError(null);
    const res = await deleteTenant({ tenantId: deleteTarget.id, confirmSlug });
    setDeleteBusy(false);
    if (res && "error" in res) {
      setDeleteError(typeof res.error === "string" ? res.error : "Error al eliminar");
      return;
    }
    setDeleteTarget(null);
  };

  const openManage = (row: TenantRow) => {
    setManageTarget(row);
    setPlan(row.subPlan ?? "plus");
    setMonths(1);
    setError(null);
  };

  const handleGrant = async () => {
    if (!manageTarget) return;
    setBusy(true);
    setError(null);
    const res = await grantSubscription({ tenantId: manageTarget.id, plan, months });
    setBusy(false);
    if (res?.error) {
      setError(typeof res.error === "string" ? res.error : "Error al otorgar");
      return;
    }
    setManageTarget(null);
  };

  const handleRevoke = async () => {
    if (!manageTarget) return;
    if (
      !confirm(
        `¿Revocar la suscripción de "${manageTarget.name}"? El tenant perderá el acceso.`,
      )
    )
      return;
    setBusy(true);
    setError(null);
    const res = await revokeSubscription({ tenantId: manageTarget.id });
    setBusy(false);
    if (res?.error) {
      setError(typeof res.error === "string" ? res.error : "Error al revocar");
      return;
    }
    setManageTarget(null);
  };

  return (
    <>
      <TableToolbar globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        emptyMessage="No hay tenants todavía."
        globalFilter={globalFilter}
        globalFilterFields={["name", "slug", "subPlan", "subStatus"]}
      >
        <Column field="name" header="Nombre" sortable />
        <Column field="slug" header="Slug" />
        <Column
          header="Suscripción"
          body={(r: TenantRow) => (
            <div className="flex flex-column gap-1">
              <Tag
                value={r.subStatus ? `${r.subPlan ?? "—"} · ${r.subStatus}` : "sin suscripción"}
                severity={subSeverity(r.subStatus)}
              />
              {r.periodEndLabel && (
                <span className="text-xs text-color-secondary">
                  hasta {r.periodEndLabel}
                </span>
              )}
            </div>
          )}
        />
        <Column field="createdAtLabel" header="Creado" />
        <Column
          header="Acciones"
          body={(r: TenantRow) => (
            <div className="flex gap-2">
              <Button
                label="Suscripción"
                outlined
                size="small"
                icon="pi pi-credit-card"
                onClick={() => openManage(r)}
              />
              <a
                href={`https://${r.slug}.vitalsyncapp.cloud/dashboard`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Button label="Abrir" text size="small" icon="pi pi-external-link" />
              </a>
              <Button
                label="Eliminar"
                text
                size="small"
                severity="danger"
                icon="pi pi-trash"
                onClick={() => openDelete(r)}
              />
            </div>
          )}
        />
      </DataTable>

      <Dialog
        header={manageTarget ? `Suscripción · ${manageTarget.name}` : "Suscripción"}
        visible={!!manageTarget}
        onHide={() => setManageTarget(null)}
        style={{ width: "440px", maxWidth: "95vw" }}
        pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
      >
        {manageTarget && (
          <div className="flex flex-column gap-4">
            <div className="surface-100 border-round-xl p-3">
              <p className="m-0 text-sm">
                Estado actual:{" "}
                <strong>
                  {manageTarget.subStatus
                    ? `${manageTarget.subPlan ?? "—"} · ${manageTarget.subStatus}`
                    : "sin suscripción"}
                </strong>
              </p>
              {manageTarget.periodEndLabel && (
                <p className="m-0 mt-1 text-xs text-color-secondary">
                  Vence: {manageTarget.periodEndLabel}
                </p>
              )}
            </div>

            <div className="flex flex-column gap-2">
              <label className="text-sm font-semibold">Plan a otorgar</label>
              <Dropdown
                value={plan}
                options={PLAN_OPTIONS}
                onChange={(e) => setPlan(e.value)}
                className="w-full"
              />
            </div>

            <div className="flex flex-column gap-2">
              <label className="text-sm font-semibold">Duración (meses)</label>
              <InputNumber
                value={months}
                onValueChange={(e) => setMonths(e.value ?? 1)}
                min={1}
                max={36}
                showButtons
                className="w-full"
              />
            </div>

            {error && <p className="m-0 text-sm text-red-600">{error}</p>}

            <div className="flex justify-content-between gap-2 pt-2">
              <Button
                label="Revocar acceso"
                outlined
                severity="danger"
                icon="pi pi-ban"
                disabled={busy || !manageTarget.subStatus}
                onClick={handleRevoke}
              />
              <Button
                label={busy ? "Aplicando…" : "Otorgar / Renovar"}
                icon="pi pi-check"
                loading={busy}
                onClick={handleGrant}
              />
            </div>
          </div>
        )}
      </Dialog>

      {/* Diálogo de borrado — IRREVERSIBLE, exige escribir el slug */}
      <Dialog
        header="Eliminar negocio"
        visible={!!deleteTarget}
        onHide={() => setDeleteTarget(null)}
        style={{ width: "460px", maxWidth: "95vw" }}
        pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
      >
        {deleteTarget && (
          <div className="flex flex-column gap-4">
            <div
              className="border-round-xl p-3"
              style={{ background: "#fde8e8", border: "1px solid #f5b5b5" }}
            >
              <p className="m-0 text-sm" style={{ color: "#a11" }}>
                <strong>Esto es irreversible.</strong> Se eliminará{" "}
                <strong>{deleteTarget.name}</strong> y <strong>todos</strong> sus datos:
                clientes, citas, ventas, servicios, staff, inventario, configuración y
                la instancia de WhatsApp. No se puede deshacer.
              </p>
            </div>

            <div className="flex flex-column gap-2">
              <label className="text-sm font-semibold">
                Para confirmar, escribe el slug: <code>{deleteTarget.slug}</code>
              </label>
              <InputText
                value={confirmSlug}
                onChange={(e) => setConfirmSlug(e.target.value)}
                placeholder={deleteTarget.slug}
                className="w-full"
                autoFocus
              />
            </div>

            {deleteError && <p className="m-0 text-sm text-red-600">{deleteError}</p>}

            <div className="flex justify-content-end gap-2 pt-2">
              <Button
                label="Cancelar"
                text
                disabled={deleteBusy}
                onClick={() => setDeleteTarget(null)}
              />
              <Button
                label={deleteBusy ? "Eliminando…" : "Eliminar definitivamente"}
                icon="pi pi-trash"
                severity="danger"
                loading={deleteBusy}
                disabled={deleteBusy || confirmSlug.trim() !== deleteTarget.slug}
                onClick={handleDelete}
              />
            </div>
          </div>
        )}
      </Dialog>
    </>
  );
}
