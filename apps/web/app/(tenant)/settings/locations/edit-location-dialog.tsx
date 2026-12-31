"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, InputText, InputSwitch, Dropdown } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { updateLocation } from "./actions";
import { SUPPORTED_TIMEZONES, DEFAULT_TIMEZONE } from "@/lib/timezones";

export type LocationEditRow = {
  id: string;
  name: string;
  address: string | null;
  city: string | null;
  phone: string | null;
  timezone: string | null;
  isActive: boolean;
};

export function EditLocationDialog({
  row,
  open,
  onClose,
  labels,
}: {
  row: LocationEditRow;
  open: boolean;
  onClose: () => void;
  labels: {
    title: string;
    name: string;
    address: string;
    city: string;
    phone: string;
    timezone: string;
    active: string;
    save: string;
    cancel: string;
  };
}) {
  const [name, setName] = useState(row.name);
  const [address, setAddress] = useState(row.address ?? "");
  const [city, setCity] = useState(row.city ?? "");
  const [phone, setPhone] = useState(row.phone ?? "");
  const [timezone, setTimezone] = useState(row.timezone ?? DEFAULT_TIMEZONE);
  const [isActive, setIsActive] = useState(row.isActive);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("name", name);
    fd.set("address", address);
    fd.set("city", city);
    fd.set("phone", phone);
    fd.set("timezone", timezone);
    fd.set("isActive", isActive ? "true" : "false");

    startTransition(async () => {
      const res = await updateLocation(row.id, fd);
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
      style={{ width: "520px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <form onSubmit={onSubmit} className="grid! gap-4">
        <FormField label={labels.name} htmlFor="edit-loc-name">
          <InputText
            id="edit-loc-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full"
          />
        </FormField>

        <FormField label={labels.address} htmlFor="edit-loc-address">
          <InputText
            id="edit-loc-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full"
          />
        </FormField>

        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label={labels.city} htmlFor="edit-loc-city">
            <InputText
              id="edit-loc-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full"
            />
          </FormField>
          <FormField label={labels.phone} htmlFor="edit-loc-phone">
            <InputText
              id="edit-loc-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full"
            />
          </FormField>
        </div>

        <FormField label={labels.timezone} htmlFor="edit-loc-timezone">
          <Dropdown
            inputId="edit-loc-timezone"
            value={timezone}
            options={SUPPORTED_TIMEZONES}
            onChange={(e) => setTimezone(e.value as string)}
            filter
            className="w-full"
          />
        </FormField>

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
