"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, Dropdown, InputText, InputTextarea, InputSwitch, InputNumber } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { updateService } from "./actions";
import type { CategoryRow } from "./category-manager";

export type ServiceEditRow = {
  id: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  durationMinutes: number;
  priceCents: number;
  costCents: number;
  commissionPercent: number;
  sessions: number;
  isActive: boolean;
};

export function EditServiceDialog({
  row,
  categories,
  open,
  onClose,
  labels,
}: {
  row: ServiceEditRow;
  categories: CategoryRow[];
  open: boolean;
  onClose: () => void;
  labels: {
    title: string;
    name: string;
    category: string;
    description: string;
    duration: string;
    price: string;
    cost: string;
    commission: string;
    active: string;
    save: string;
    cancel: string;
  };
}) {
  const [name, setName] = useState(row.name);
  const [categoryId, setCategoryId] = useState<string | null>(row.categoryId);
  const [description, setDescription] = useState(row.description ?? "");
  const [durationMinutes, setDuration] = useState<number>(row.durationMinutes);
  const [priceCents, setPrice] = useState<number>(row.priceCents);
  const [costCents, setCost] = useState<number>(row.costCents);
  const [commission, setCommission] = useState<number>(row.commissionPercent);
  const [sessions, setSessions] = useState<number>(row.sessions);
  const [isActive, setIsActive] = useState(row.isActive);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("name", name);
    fd.set("categoryId", categoryId ?? "");
    fd.set("description", description);
    fd.set("durationMinutes", String(durationMinutes));
    fd.set("priceCents", String(priceCents));
    fd.set("costCents", String(costCents));
    fd.set("commissionPercent", String(commission));
    fd.set("sessions", String(sessions));
    fd.set("isActive", isActive ? "true" : "false");

    startTransition(async () => {
      const res = await updateService(row.id, fd);
      if (res && "error" in res) {
        setError(typeof res.error === "string" ? res.error : "Error al guardar");
        return;
      }
      onClose();
    });
  };

  return (
    <Dialog
      header={labels.title}
      visible={open}
      onHide={onClose}
      modal
      draggable={false}
      style={{ width: "520px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <form onSubmit={onSubmit} className="flex flex-col gap-4 px-1">
        <FormField label={labels.name} htmlFor="edit-svc-name">
          <InputText
            id="edit-svc-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full"
          />
        </FormField>

        <FormField label={`${labels.category} (opcional)`} htmlFor="edit-svc-category">
          <Dropdown
            inputId="edit-svc-category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.value ?? null)}
            options={categories.map((c) => ({ label: c.name, value: c.id }))}
            placeholder="— Sin categoría —"
            showClear
            filter
            className="w-full"
          />
        </FormField>

        <FormField label={labels.description} htmlFor="edit-svc-desc">
          <InputTextarea
            id="edit-svc-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full"
          />
        </FormField>

        <div className="grid! grid-cols-2! gap-3 sm:grid-cols-4!">
          <FormField label={labels.duration} htmlFor="edit-svc-duration">
            <InputNumber
              inputId="edit-svc-duration"
              value={durationMinutes}
              onValueChange={(e) => setDuration(e.value ?? 0)}
              min={5}
              max={1440}
              suffix=" min"
              className="w-full"
              inputClassName="w-full"
            />
          </FormField>
          <FormField label="Sesiones" htmlFor="edit-svc-sessions">
            <InputNumber
              inputId="edit-svc-sessions"
              value={sessions}
              onValueChange={(e) => setSessions(e.value ?? 1)}
              min={1}
              max={500}
              className="w-full"
              inputClassName="w-full"
            />
          </FormField>
          <FormField label={labels.price} htmlFor="edit-svc-price">
            <InputNumber
              inputId="edit-svc-price"
              value={priceCents}
              onValueChange={(e) => setPrice(e.value ?? 0)}
              min={0}
              mode="currency"
              currency="COP"
              locale="es-CO"
              className="w-full"
              inputClassName="w-full"
            />
          </FormField>
          <FormField label={labels.cost} htmlFor="edit-svc-cost">
            <InputNumber
              inputId="edit-svc-cost"
              value={costCents}
              onValueChange={(e) => setCost(e.value ?? 0)}
              min={0}
              mode="currency"
              currency="COP"
              locale="es-CO"
              className="w-full"
              inputClassName="w-full"
            />
          </FormField>
          <FormField label={labels.commission} htmlFor="edit-svc-commission">
            <InputNumber
              inputId="edit-svc-commission"
              value={commission}
              onValueChange={(e) => setCommission(e.value ?? 0)}
              min={0}
              max={100}
              suffix=" %"
              className="w-full"
              inputClassName="w-full"
            />
          </FormField>
        </div>

        <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2">
          <span className="text-sm font-medium">{labels.active}</span>
          <InputSwitch checked={isActive} onChange={(e) => setIsActive(e.value)} />
        </label>

        {error && <p className="m-0 text-sm text-red-600">{error}</p>}

        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" outlined label={labels.cancel} onClick={onClose} disabled={pending} />
          <Button
            type="submit"
            icon="pi pi-check"
            loading={pending}
            disabled={pending || !name}
            label={labels.save}
          />
        </div>
      </form>
    </Dialog>
  );
}
