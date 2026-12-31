"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, Dropdown, InputNumber, InputText, InputTextarea, Tag } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { PrimeCalendarControlled } from "@/components/prime/calendar-fields";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { useMoney } from "@/components/currency-provider";
import { toYmd } from "@/lib/date-utils";
import {
  SupplyAdjustDialog,
  type SupplyOverride,
} from "@/components/supplies/supply-adjust-dialog";
import {
  updateClientPackage,
  updateClientPackageStatus,
  registerNextSession,
  recordPackagePayment,
  updatePackagePayment,
  deletePackagePayment,
  saveSessionDetails,
  deleteClientPackage,
  deleteClientPackageSession,
  addSessionsToClientPackageItem,
  addProductToClientPackage,
  updateClientPackageProduct,
  removeClientPackageProduct,
  toggleClientPackageProductPaid,
} from "@/app/(tenant)/packages/actions";

/**
 * Botón de editar (solo ícono). Mismo tamaño que el de eliminar para que las
 * acciones de una fila se lean como un par, pero en gris para que la acción
 * destructiva siga siendo la que resalta. Toma color al pasar el mouse.
 */
function EditIconButton({ tooltip, onClick }: { tooltip: string; onClick: () => void }) {
  return (
    <Button
      type="button"
      icon="pi pi-pencil"
      outlined
      size="small"
      severity="secondary"
      aria-label={tooltip}
      tooltip={tooltip}
      tooltipOptions={{ position: "top", className: "text-xs whitespace-nowrap" }}
      className="size-9!! p-0! border-border! text-muted-foreground! transition-colors hover:border-primary! hover:text-primary!"
      onClick={onClick}
    />
  );
}

/** Date almacenada → "YYYY-MM-DD" para los pickers (fechas se guardan a mediodía UTC). */
function dateToYmd(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : toYmd(d);
}

type AbonoMethod = "cash" | "transfer" | "card";
const METHOD_OPTIONS: { label: string; value: AbonoMethod }[] = [
  { label: "Efectivo", value: "cash" },
  { label: "Transferencia", value: "transfer" },
  { label: "Tarjeta", value: "card" },
];
const METHOD_LABEL: Record<string, string> = { cash: "Efectivo", transfer: "Transferencia", card: "Tarjeta" };

export type PackagePayment = {
  id: string;
  amountCents: number;
  method: string;
  paidAt: Date;
  notes: string | null;
};

type Session = {
  id: string;
  sessionNumber: number;
  status: "pending" | "completed" | "skipped";
  completedAt: Date | null;
  bookingId: string | null;
  notes: string | null;
};

type PackageItem = {
  id: string;
  sessions: number;
  serviceName: string | null;
  productName: string | null;
  sessionRows: Session[];
};

export type PackageProductLine = {
  id: string;
  productId: string | null;
  name: string;
  qty: number;
  unitPriceCents: number;
  paidAt: Date | null;
  notes: string | null;
};

export type ClientPackageData = {
  id: string;
  packageName: string;
  promoLabel: string | null;
  /** Total acordado del tratamiento. */
  paidCents: number;
  /** Suma de abonos registrados. */
  abonadoCents: number;
  /** Saldo pendiente (total − abonado). */
  saldoCents: number;
  payments: PackagePayment[];
  status: "active" | "completed" | "cancelled" | "paused";
  purchasedAt: Date;
  expiresAt: Date | null;
  items: PackageItem[];
  products: PackageProductLine[];
};

const STATUS_OPTIONS = [
  { label: "Activo", value: "active" },
  { label: "Completado", value: "completed" },
  { label: "Cancelado", value: "cancelled" },
  { label: "Pausado", value: "paused" },
];

const SESSION_STATUS_OPTIONS = [
  { label: "Pendiente", value: "pending" },
  { label: "Completada", value: "completed" },
  { label: "Omitida", value: "skipped" },
];

function SessionPip({ status }: { status: string }) {
  const color =
    status === "completed"
      ? "bg-green-500"
      : status === "skipped"
      ? "bg-yellow-400"
      : "bg-muted-foreground/25";
  return (
    <span
      className={`inline-block size-3 rounded-full border border-border ${color}`}
      title={status}
    />
  );
}

function ItemRow({
  item,
  serviceName,
  clientPackageId,
}: {
  item: PackageItem;
  serviceName: string;
  clientPackageId: string;
}) {
  const name = item.serviceName ?? item.productName ?? "—";
  const completed = item.sessionRows.filter((s) => s.status === "completed").length;
  const pct = Math.round((completed / Math.max(item.sessions, 1)) * 100);
  const [editing, setEditing] = useState<Session | null>(null);
  const [addingSessions, setAddingSessions] = useState(false);

  return (
    <div className="space-y-2">
      {/* Name + counter */}
      <div className="flex items-center justify-between text-sm">
        <span className="font-medium">{name}</span>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground tabular-nums">
            {completed}/{item.sessions}
          </span>
          <button
            type="button"
            title="Agregar más sesiones a este tratamiento"
            onClick={() => setAddingSessions(true)}
            className="flex items-center justify-center size-5 rounded-full border border-border text-muted-foreground hover:border-primary hover:text-primary transition-colors"
          >
            <i className="pi pi-plus text-[10px]" />
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="h-2 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Session chips — click to set status + write what was done */}
      <div className="flex flex-wrap gap-1.5">
        {item.sessionRows.map((sess) => {
          const hasNote = Boolean(sess.notes && sess.notes.trim());
          return (
            <button
              key={sess.id}
              type="button"
              title={
                hasNote
                  ? `Sesión ${sess.sessionNumber} (${sess.status}) — ${sess.notes}`
                  : `Sesión ${sess.sessionNumber}: ${sess.status} · clic para editar`
              }
              onClick={() => setEditing(sess)}
              className="flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-xs hover:bg-muted transition-colors"
            >
              <SessionPip status={sess.status} />
              <span>{sess.sessionNumber}</span>
              {hasNote && <i className="pi pi-pencil text-[10px] text-primary" />}
            </button>
          );
        })}
      </div>

      <SessionDialog
        session={editing}
        serviceName={serviceName}
        onClose={() => setEditing(null)}
      />

      <AddSessionsDialog
        open={addingSessions}
        itemName={name}
        clientPackageId={clientPackageId}
        packageItemId={item.id}
        onClose={() => setAddingSessions(false)}
      />
    </div>
  );
}

/** Agrega N sesiones más a un ítem ya asignado (el cliente compra sesiones extra). */
function AddSessionsDialog({
  open,
  itemName,
  clientPackageId,
  packageItemId,
  onClose,
}: {
  open: boolean;
  itemName: string;
  clientPackageId: string;
  packageItemId: string;
  onClose: () => void;
}) {
  const [extra, setExtra] = useState<number>(1);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await addSessionsToClientPackageItem(clientPackageId, packageItemId, extra);
      if (res && "error" in res) {
        setError(res.error);
        return;
      }
      setExtra(1);
      onClose();
    });
  };

  return (
    <Dialog
      header="Agregar sesiones"
      visible={open}
      onHide={onClose}
      modal
      draggable={false}
      style={{ width: "360px", maxWidth: "95vw" }}
    >
      <form onSubmit={submit} className="flex flex-col gap-4 pt-1">
        <p className="m-0 text-sm text-muted-foreground">
          ¿Cuántas sesiones más de <span className="font-medium text-foreground">{itemName}</span> quieres agregar?
        </p>
        <FormField label="Sesiones a agregar" htmlFor="add-sessions-count">
          <InputNumber
            inputId="add-sessions-count"
            value={extra}
            onValueChange={(e) => setExtra(e.value ?? 1)}
            min={1}
            max={100}
            showButtons
            className="w-full"
            inputClassName="w-full"
          />
        </FormField>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button type="button" outlined label="Cancelar" onClick={onClose} disabled={pending} />
          <Button type="submit" icon="pi pi-plus" label="Agregar" loading={pending} disabled={pending || extra < 1} />
        </div>
      </form>
    </Dialog>
  );
}

function SessionDialog({
  session,
  serviceName,
  onClose,
}: {
  session: Session | null;
  serviceName: string;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<Session["status"]>("pending");
  const [notes, setNotes] = useState("");
  const [doneAt, setDoneAt] = useState<string | null>(null);
  const [supplyOpen, setSupplyOpen] = useState(false);

  // Sincroniza el estado local cada vez que se abre una sesión distinta.
  const [loadedId, setLoadedId] = useState<string | null>(null);
  if (session && session.id !== loadedId) {
    setLoadedId(session.id);
    setStatus(session.status);
    setNotes(session.notes ?? "");
    setDoneAt(dateToYmd(session.completedAt));
  }

  const persist = (supplyOverrides: SupplyOverride[] | null) =>
    startTransition(async () => {
      if (!session) return;
      await saveSessionDetails(session.id, {
        status,
        notes,
        completedAt: doneAt,
        supplyOverrides,
      });
      setSupplyOpen(false);
      onClose();
    });

  const save = () => {
    if (!session) return;
    // Al dar por completada la sesión se confirma qué insumos se gastaron.
    if (status === "completed" && session.status !== "completed") {
      setSupplyOpen(true);
      return;
    }
    persist(null);
  };

  return (
    <Dialog
      header={session ? `Sesión ${session.sessionNumber} — ${serviceName}` : "Sesión"}
      visible={session !== null}
      onHide={onClose}
      modal
      draggable={false}
      style={{ width: "440px", maxWidth: "95vw" }}
    >
      <div className="flex flex-col gap-4 pt-1">
        <FormField label="Estado">
          <div className="flex gap-2">
            {SESSION_STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setStatus(opt.value as Session["status"])}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-sm transition-colors ${
                  status === opt.value
                    ? "border-primary bg-primary/10 font-medium text-primary"
                    : "border-border bg-card hover:bg-muted"
                }`}
              >
                <SessionPip status={opt.value} />
                {opt.label}
              </button>
            ))}
          </div>
        </FormField>

        {status === "completed" && (
          <FormField
            label="Fecha de realización"
            helpText="Déjala vacía para usar la fecha de hoy."
          >
            <PrimeCalendarControlled
              value={doneAt}
              onChange={(val) => setDoneAt(val || null)}
              className="w-full"
            />
          </FormField>
        )}

        <FormField
          label="Nota de la sesión"
          htmlFor="session-notes"
          helpText="Qué se hizo y qué quedó pendiente (para no repetir procedimientos)."
        >
          <InputTextarea
            id="session-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={5}
            autoResize
            maxLength={2000}
            className="w-full"
            placeholder="Ej: Se aplicó cavitación zona abdomen. Pendiente brazos próxima sesión."
          />
        </FormField>

        <div className="flex items-center justify-between border-t border-border pt-3">
          <ConfirmDeleteButton
            label="Eliminar sesión"
            message="¿Eliminar esta sesión? Se borrará permanentemente."
            onConfirm={async () => { if (session) { await deleteClientPackageSession(session.id); onClose(); } }}
          />
          <div className="flex gap-2">
            <Button type="button" outlined label="Cancelar" onClick={onClose} disabled={pending} />
            <Button type="button" icon="pi pi-check" label="Guardar" onClick={save} loading={pending} />
          </div>
        </div>
      </div>

      <SupplyAdjustDialog
        visible={supplyOpen}
        source={session ? { kind: "package_session", id: session.id } : null}
        title="Insumos usados en esta sesión"
        confirmLabel="Completar sesión"
        pending={pending}
        onCancel={() => setSupplyOpen(false)}
        onConfirm={(overrides) => persist(overrides)}
      />
    </Dialog>
  );
}

function AbonosBlock({ cp }: { cp: ClientPackageData }) {
  const money = useMoney();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<PackagePayment | null>(null);
  const [pending, startTransition] = useTransition();
  const productsTotalCents = cp.products.reduce((s, p) => s + p.qty * p.unitPriceCents, 0);
  const paidProductsTotalCents = cp.products
    .filter((p) => p.paidAt)
    .reduce((s, p) => s + p.qty * p.unitPriceCents, 0);
  const grandTotalCents = cp.paidCents + productsTotalCents;
  const effectiveAbonadoCents = cp.abonadoCents + paidProductsTotalCents;
  const grandSaldoCents = grandTotalCents - effectiveAbonadoCents;
  const fullyPaid = grandSaldoCents <= 0;

  const remove = (id: string) =>
    startTransition(async () => {
      await deletePackagePayment(id);
    });

  return (
    <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-3">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="m-0 text-[11px] uppercase tracking-wide text-muted-foreground">Total</p>
          <p className="m-0 font-semibold">{money(grandTotalCents)}</p>
          {productsTotalCents > 0 && (
            <p className="m-0 text-[10px] text-muted-foreground">incl. {money(productsTotalCents)} prod.</p>
          )}
        </div>
        <div>
          <p className="m-0 text-[11px] uppercase tracking-wide text-muted-foreground">Abonado</p>
          <p className="m-0 font-semibold text-green-600">{money(effectiveAbonadoCents)}</p>
        </div>
        <div>
          <p className="m-0 text-[11px] uppercase tracking-wide text-muted-foreground">Saldo</p>
          <p className={`m-0 font-semibold ${fullyPaid ? "text-muted-foreground" : "text-amber-600"}`}>{money(grandSaldoCents)}</p>
        </div>
      </div>

      {cp.payments.length > 0 && (
        <ul className="m-0 flex flex-col gap-1 p-0">
          {cp.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg bg-card px-3 py-1.5 text-sm">
              <span className="flex items-center gap-2">
                <span className="font-medium">{money(p.amountCents)}</span>
                <span className="text-xs text-muted-foreground">
                  {METHOD_LABEL[p.method] ?? p.method} · {new Date(p.paidAt).toLocaleDateString("es-CO")}
                  {p.notes ? ` · ${p.notes}` : ""}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                <EditIconButton tooltip="Editar abono" onClick={() => setEditing(p)} />
                <ConfirmDeleteButton onConfirm={() => remove(p.id)} label="" />
              </span>
            </li>
          ))}
        </ul>
      )}

      <Button
        type="button"
        size="small"
        outlined
        icon="pi pi-plus"
        label="Registrar abono"
        disabled={pending || fullyPaid}
        onClick={() => setOpen(true)}
      />
      {fullyPaid && cp.paidCents > 0 && (
        <span className="ml-2 text-xs text-green-600">Tratamiento pagado por completo</span>
      )}

      <AbonoDialog
        key={editing?.id ?? "new"}
        open={open || editing !== null}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        clientPackageId={cp.id}
        saldoCents={grandSaldoCents}
        payment={editing}
      />
    </div>
  );
}

function AbonoDialog({
  open,
  onClose,
  clientPackageId,
  saldoCents,
  payment = null,
}: {
  open: boolean;
  onClose: () => void;
  clientPackageId: string;
  saldoCents: number;
  /** Si viene, el diálogo edita ese abono en vez de crear uno nuevo. */
  payment?: PackagePayment | null;
}) {
  const money = useMoney();
  const isEdit = payment !== null;
  const [amount, setAmount] = useState<number>(payment?.amountCents ?? 0);
  const [method, setMethod] = useState<AbonoMethod>((payment?.method as AbonoMethod) ?? "cash");
  const [date, setDate] = useState<string | null>(
    () => dateToYmd(payment?.paidAt) ?? toYmd(new Date()),
  );
  const [notes, setNotes] = useState(payment?.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Al editar, el saldo disponible incluye el monto actual del abono.
  const saldoDisponible = saldoCents + (payment?.amountCents ?? 0);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!date) {
      setError("Selecciona la fecha del abono.");
      return;
    }
    startTransition(async () => {
      const res = payment
        ? await updatePackagePayment({
            id: payment.id,
            amountCents: amount,
            method,
            paidAt: date,
            notes: notes || null,
          })
        : await recordPackagePayment({
            clientPackageId,
            amountCents: amount,
            method,
            paidAt: date,
            notes: notes || null,
          });
      if (res && "error" in res) {
        setError(res.error);
        return;
      }
      if (!payment) {
        setAmount(0);
        setNotes("");
      }
      onClose();
    });
  };

  return (
    <Dialog header={isEdit ? "Editar abono" : "Registrar abono"} visible={open} onHide={onClose} modal draggable={false} style={{ width: "440px", maxWidth: "95vw" }}>
      <form onSubmit={submit} className="flex flex-col gap-4 px-1 pt-1">
        <p className="m-0 text-sm text-muted-foreground">Saldo pendiente: <strong>{money(saldoDisponible)}</strong></p>
        <div className="grid! grid-cols-2! gap-3">
          <FormField label="Monto" htmlFor="abono-amount">
            <InputNumber inputId="abono-amount" value={amount} onValueChange={(e) => setAmount(e.value ?? 0)} min={0} mode="decimal" className="w-full" inputClassName="w-full" />
          </FormField>
          <FormField label="Método" htmlFor="abono-method">
            <Dropdown inputId="abono-method" value={method} options={METHOD_OPTIONS} onChange={(e) => setMethod(e.value)} className="w-full" />
          </FormField>
        </div>
        <FormField label="Fecha">
          <PrimeCalendarControlled
            value={date}
            onChange={(val) => setDate(val || null)}
            className="w-full"
          />
        </FormField>
        <FormField label="Nota (opcional)" htmlFor="abono-notes">
          <InputText id="abono-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className="w-full" />
        </FormField>
        {error && <p className="m-0 text-sm text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" outlined label="Cancelar" onClick={onClose} disabled={pending} />
          <Button type="submit" icon="pi pi-check" label={isEdit ? "Guardar cambios" : "Guardar abono"} loading={pending} disabled={pending || amount <= 0} />
        </div>
      </form>
    </Dialog>
  );
}

type ProductCatalogItem = { id: string; name: string; priceCents: number };

function PackageProductsBlock({ cp, catalog }: { cp: ClientPackageData; catalog: ProductCatalogItem[] }) {
  const money = useMoney();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [customName, setCustomName] = useState("");
  const [qty, setQty] = useState(1);
  const [price, setPrice] = useState(0);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const catalogOptions = catalog.map((p) => ({ label: p.name, value: p.id }));

  const openNew = () => {
    setEditingId(null);
    setSelectedProductId(null);
    setCustomName("");
    setQty(1);
    setPrice(0);
    setNotes("");
    setError(null);
    setOpen(true);
  };

  const openEdit = (line: PackageProductLine) => {
    setEditingId(line.id);
    setSelectedProductId(line.productId);
    setCustomName(line.name);
    setQty(line.qty);
    setPrice(line.unitPriceCents);
    setNotes(line.notes ?? "");
    setError(null);
    setOpen(true);
  };

  const handleSelectProduct = (id: string | null) => {
    setSelectedProductId(id);
    if (id) {
      const found = catalog.find((p) => p.id === id);
      if (found) {
        setCustomName(found.name);
        setPrice(found.priceCents);
      }
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const name = customName.trim();
    if (!name) { setError("Ingresa un nombre para el producto."); return; }
    if (price < 0) { setError("El precio no puede ser negativo."); return; }
    startTransition(async () => {
      const res = editingId
        ? await updateClientPackageProduct({
            productLineId: editingId,
            name,
            qty: Math.max(1, qty),
            unitPriceCents: Math.trunc(price),
            notes: notes || null,
          })
        : await addProductToClientPackage({
            clientPackageId: cp.id,
            productId: selectedProductId,
            name,
            qty: Math.max(1, qty),
            unitPriceCents: Math.trunc(price),
            notes: notes || null,
          });
      if (res && "error" in res) { setError(String(res.error)); return; }
      setOpen(false);
      setEditingId(null);
      setSelectedProductId(null);
      setCustomName("");
      setQty(1);
      setPrice(0);
      setNotes("");
    });
  };

  return (
    <div className="rounded-xl border border-border bg-muted/20 p-3 space-y-3">
      <p className="m-0 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Productos del paquete</p>

      {cp.products.length > 0 && (
        <ul className="m-0 flex flex-col gap-1.5 p-0">
          {cp.products.map((line) => (
            <li key={line.id} className="flex items-center justify-between gap-2 rounded-lg bg-card px-3 py-2 text-sm">
              <div className="flex flex-col min-w-0">
                <span className="font-medium truncate">{line.qty > 1 ? `${line.qty}x ` : ""}{line.name}</span>
                <span className="text-xs text-muted-foreground">
                  {money(line.unitPriceCents * line.qty)}
                  {line.notes ? ` · ${line.notes}` : ""}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  title={line.paidAt ? "Marcar como pendiente" : "Marcar como pagado"}
                  onClick={() => startTransition(async () => { await toggleClientPackageProductPaid(line.id, !line.paidAt); })}
                  className={`rounded-full px-2 py-0.5 text-xs font-medium border transition-colors ${
                    line.paidAt
                      ? "border-green-300 bg-green-50 text-green-700 hover:bg-green-100"
                      : "border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100"
                  }`}
                >
                  {line.paidAt ? "Pagado" : "Pendiente"}
                </button>
                <EditIconButton tooltip="Editar producto" onClick={() => openEdit(line)} />
                <ConfirmDeleteButton
                  label=""
                  message={`¿Eliminar "${line.name}" del paquete?`}
                  onConfirm={() => removeClientPackageProduct(line.id)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

      <Button type="button" size="small" outlined icon="pi pi-plus" label="Agregar producto" disabled={pending} onClick={openNew} />

      <Dialog header={editingId ? "Editar producto del paquete" : "Agregar producto al paquete"} visible={open} onHide={() => setOpen(false)} modal draggable={false} style={{ width: "460px", maxWidth: "95vw" }}>
        <form onSubmit={submit} className="flex flex-col gap-4 pt-1">
          {!editingId && (
            <FormField label="Producto del catálogo (opcional)" htmlFor="pkg-product-select">
              <Dropdown
                inputId="pkg-product-select"
                value={selectedProductId}
                options={[{ label: "— Personalizado —", value: null }, ...catalogOptions]}
                onChange={(e) => handleSelectProduct(e.value)}
                className="w-full"
                placeholder="Seleccionar producto..."
                filter
              />
            </FormField>
          )}
          <FormField label="Nombre" htmlFor="pkg-product-name">
            <InputText
              id="pkg-product-name"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              maxLength={255}
              className="w-full"
              placeholder="Ej: Crema hidratante"
            />
          </FormField>
          <div className="grid! grid-cols-2! gap-3">
            <FormField label="Cantidad" htmlFor="pkg-product-qty">
              <InputNumber inputId="pkg-product-qty" value={qty} onValueChange={(e) => setQty(e.value ?? 1)} min={1} mode="decimal" className="w-full" inputClassName="w-full" />
            </FormField>
            <FormField label="Precio unitario" htmlFor="pkg-product-price">
              <InputNumber inputId="pkg-product-price" value={price} onValueChange={(e) => setPrice(e.value ?? 0)} min={0} mode="decimal" className="w-full" inputClassName="w-full" />
            </FormField>
          </div>
          <FormField label="Nota (opcional)" htmlFor="pkg-product-notes">
            <InputText id="pkg-product-notes" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} className="w-full" />
          </FormField>
          {error && <p className="m-0 text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" outlined label="Cancelar" onClick={() => setOpen(false)} disabled={pending} />
            <Button type="submit" icon="pi pi-check" label={editingId ? "Guardar cambios" : "Agregar"} loading={pending} />
          </div>
        </form>
      </Dialog>
    </div>
  );
}

/**
 * Edición del paquete ya asignado: fecha de compra, vencimiento, total y estado.
 * Las sesiones, abonos y productos se editan desde sus propios bloques.
 */
function EditPackageDialog({
  cp,
  open,
  onClose,
}: {
  cp: ClientPackageData;
  open: boolean;
  onClose: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [purchasedAt, setPurchasedAt] = useState<string | null>(() => dateToYmd(cp.purchasedAt));
  const [expiresAt, setExpiresAt] = useState<string | null>(() => dateToYmd(cp.expiresAt));
  const [total, setTotal] = useState<number>(cp.paidCents);
  const [status, setStatus] = useState<ClientPackageData["status"]>(cp.status);
  const [error, setError] = useState<string | null>(null);

  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    if (!purchasedAt) {
      setError("La fecha de compra es obligatoria.");
      return;
    }
    startTransition(async () => {
      const res = await updateClientPackage(cp.id, {
        paidCents: Math.max(0, Math.trunc(total)),
        purchasedAt,
        expiresAt: expiresAt ?? null,
        status,
      });
      if (res && "error" in res) {
        setError(res.error);
        return;
      }
      onClose();
    });
  };

  return (
    <Dialog
      header="Editar paquete"
      visible={open}
      onHide={onClose}
      modal
      draggable={false}
      style={{ width: "460px", maxWidth: "95vw" }}
    >
      <form onSubmit={submit} className="flex flex-col gap-4 pt-1">
        <p className="m-0 truncate text-sm font-medium text-muted-foreground">{cp.packageName}</p>
        <FormField label="Fecha de compra">
          <PrimeCalendarControlled
            value={purchasedAt}
            onChange={(val) => setPurchasedAt(val || null)}
            className="w-full"
          />
        </FormField>

        <FormField label="Vence el (opcional)" helpText="Déjalo vacío si el paquete no caduca.">
          <PrimeCalendarControlled
            value={expiresAt}
            onChange={(val) => setExpiresAt(val || null)}
            className="w-full"
          />
        </FormField>

        <FormField
          label="Total del tratamiento"
          htmlFor="edit-pkg-total"
          helpText="No puede quedar por debajo de lo ya abonado."
        >
          <InputNumber
            inputId="edit-pkg-total"
            value={total}
            onValueChange={(e) => setTotal(e.value ?? 0)}
            min={0}
            mode="currency"
            currency="COP"
            locale="es-CO"
            minFractionDigits={0}
            className="w-full"
            inputClassName="w-full"
          />
        </FormField>

        <FormField label="Estado" htmlFor="edit-pkg-status">
          <Dropdown
            inputId="edit-pkg-status"
            value={status}
            options={STATUS_OPTIONS}
            onChange={(e) => setStatus(e.value)}
            className="w-full"
          />
        </FormField>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button type="button" outlined label="Cancelar" onClick={onClose} disabled={pending} />
          <Button type="submit" icon="pi pi-check" label="Guardar cambios" loading={pending} />
        </div>
      </form>
    </Dialog>
  );
}

/**
 * Botón suelto de edición, para usar donde no se muestra la tarjeta completa
 * (p. ej. el historial de paquetes ya completados y pagados).
 */
export function EditClientPackageButton({ cp }: { cp: ClientPackageData }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <EditIconButton tooltip="Editar paquete" onClick={() => setOpen(true)} />
      <EditPackageDialog
        key={`${cp.purchasedAt}-${cp.expiresAt}-${cp.paidCents}-${cp.status}`}
        cp={cp}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function ClientPackageCard({ cp, productCatalog }: { cp: ClientPackageData; productCatalog: ProductCatalogItem[] }) {
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [supplyOpen, setSupplyOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const money = useMoney();

  const totalSessions = cp.items.reduce((a, it) => a + it.sessions, 0);
  const completedSessions = cp.items.reduce(
    (a, it) => a + it.sessionRows.filter((s) => s.status === "completed").length,
    0
  );
  const pendingSessions = totalSessions - completedSessions;
  const isActive = cp.status === "active" && pendingSessions > 0;

  // Misma selección que hace el servidor: primera pendiente por sessionNumber.
  // Solo se usa para precargar la receta correcta en el diálogo.
  const nextPendingSession = cp.items
    .flatMap((it) => it.sessionRows)
    .filter((s) => s.status === "pending")
    .sort((a, b) => a.sessionNumber - b.sessionNumber)[0];

  function registerNext(supplyOverrides: SupplyOverride[] | null) {
    startTransition(async () => {
      const result = await registerNextSession(cp.id, supplyOverrides);
      setSupplyOpen(false);
      if (result && "error" in result) {
        setFeedback(result.error ?? "Error desconocido");
        setTimeout(() => setFeedback(null), 3000);
        return;
      }
      if (result && "sessionNumber" in result) {
        setFeedback(`✓ Sesión ${result.sessionNumber} registrada`);
        setTimeout(() => setFeedback(null), 3000);
      }
    });
  }

  function handleRegisterNext() {
    setSupplyOpen(true);
  }

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-4">
      <SupplyAdjustDialog
        visible={supplyOpen}
        source={
          nextPendingSession ? { kind: "package_session", id: nextPendingSession.id } : null
        }
        title="Insumos usados en esta sesión"
        confirmLabel="Registrar sesión"
        pending={pending}
        onCancel={() => setSupplyOpen(false)}
        onConfirm={(overrides) => registerNext(overrides)}
      />

      {/* ── Header ── */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="m-0 font-semibold truncate">{cp.packageName}</p>
            {cp.promoLabel && (
              <Tag value={cp.promoLabel} severity="warning" className="text-xs" />
            )}
          </div>
          <p className="m-0 text-xs text-muted-foreground mt-0.5">
            {new Date(cp.purchasedAt).toLocaleDateString("es-CO")} ·{" "}
            {money(cp.paidCents)}
            {cp.expiresAt && (
              <> · vence {new Date(cp.expiresAt).toLocaleDateString("es-CO")}</>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Dropdown
            value={cp.status}
            options={STATUS_OPTIONS}
            onChange={(e) =>
              startTransition(async () => {
                await updateClientPackageStatus(cp.id, e.value);
              })
            }
            className="text-sm"
            style={{ minWidth: "120px" }}
            disabled={pending}
          />
          <EditIconButton tooltip="Editar paquete" onClick={() => setEditing(true)} />
          <ConfirmDeleteButton
            label=""
            message="¿Eliminar este paquete y todas sus sesiones? Esta acción no se puede deshacer."
            onConfirm={() => deleteClientPackage(cp.id)}
          />
        </div>
      </div>

      <EditPackageDialog
        key={`${cp.purchasedAt}-${cp.expiresAt}-${cp.paidCents}-${cp.status}`}
        cp={cp}
        open={editing}
        onClose={() => setEditing(false)}
      />

      {/* ── Abonos (pagos parciales del tratamiento) ── */}
      <AbonosBlock cp={cp} />

      {/* ── Productos del paquete ── */}
      <PackageProductsBlock cp={cp} catalog={productCatalog} />

      {/* ── ONE-CLICK button (prominent) ── */}
      {isActive && (
        <button
          type="button"
          onClick={handleRegisterNext}
          disabled={pending}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-foreground font-semibold py-3 px-4 text-sm hover:opacity-90 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {pending ? (
            <i className="pi pi-spin pi-spinner" />
          ) : (
            <i className="pi pi-check-circle text-base" />
          )}
          Registrar sesión {completedSessions + 1}/{totalSessions}
        </button>
      )}

      {cp.status === "completed" && (
        <div className="flex items-center justify-center gap-2 rounded-xl bg-green-50 border border-green-200 py-2 px-4 text-sm text-green-700 font-medium">
          <i className="pi pi-check-circle" />
          Todas las sesiones completadas
        </div>
      )}

      {feedback && (
        <p className="text-center text-sm font-medium text-primary">{feedback}</p>
      )}

      {/* ── Session detail per item ── */}
      <div className="space-y-4 pt-1 border-t border-border">
        {cp.items.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            serviceName={item.serviceName ?? item.productName ?? "Sesión"}
            clientPackageId={cp.id}
          />
        ))}
      </div>
    </div>
  );
}

export function ClientPackagesSection({
  clientPackages,
  productCatalog = [],
}: {
  clientPackages: ClientPackageData[];
  productCatalog?: ProductCatalogItem[];
}) {
  if (clientPackages.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Este cliente no tiene sesiones o paquetes asignados.
      </p>
    );
  }

  const sorted = [...clientPackages].sort((a, b) => {
    const order = { active: 0, paused: 1, completed: 2, cancelled: 3 };
    return (order[a.status] ?? 9) - (order[b.status] ?? 9);
  });

  return (
    <div className="space-y-4">
      {sorted.map((cp) => (
        <ClientPackageCard key={cp.id} cp={cp} productCatalog={productCatalog} />
      ))}
    </div>
  );
}
