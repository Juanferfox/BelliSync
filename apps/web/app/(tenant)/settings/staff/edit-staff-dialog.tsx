"use client";

import { useState, useTransition } from "react";
import {
  Button,
  Dialog,
  InputText,
  InputSwitch,
  MultiSelect,
  Dropdown,
} from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { updateStaff } from "./actions";

export type StaffEditRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  locationId: string | null;
  isActive: boolean;
  serviceIds: string[];
};

export function EditStaffDialog({
  row,
  open,
  onClose,
  services,
  locations,
  labels,
}: {
  row: StaffEditRow;
  open: boolean;
  onClose: () => void;
  services: { label: string; value: string }[];
  locations: { label: string; value: string }[];
  labels: {
    title: string;
    name: string;
    email: string;
    phone: string;
    location: string;
    locationPlaceholder: string;
    services: string;
    servicesPlaceholder: string;
    active: string;
    save: string;
    cancel: string;
  };
}) {
  const [name, setName] = useState(row.name);
  const [email, setEmail] = useState(row.email ?? "");
  const [phone, setPhone] = useState(row.phone ?? "");
  const [locationId, setLocationId] = useState<string | null>(row.locationId);
  const [selectedServices, setSelectedServices] = useState<string[]>(row.serviceIds);
  const [isActive, setIsActive] = useState(row.isActive);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("name", name);
    if (email) fd.set("email", email);
    if (phone) fd.set("phone", phone);
    if (locationId) fd.set("locationId", locationId);
    for (const id of selectedServices) fd.append("serviceIds", id);
    fd.set("isActive", isActive ? "true" : "false");

    startTransition(async () => {
      const res = await updateStaff(row.id, fd);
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
      style={{ width: "560px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <form onSubmit={onSubmit} className="grid! gap-4">
        <FormField label={labels.name} htmlFor="edit-staff-name">
          <InputText
            id="edit-staff-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full"
          />
        </FormField>

        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label={labels.email} htmlFor="edit-staff-email">
            <InputText
              id="edit-staff-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full"
            />
          </FormField>
          <FormField label={labels.phone} htmlFor="edit-staff-phone">
            <InputText
              id="edit-staff-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full"
            />
          </FormField>
        </div>

        <FormField label={labels.location} htmlFor="edit-staff-location">
          <Dropdown
            inputId="edit-staff-location"
            value={locationId}
            options={locations}
            onChange={(e) => setLocationId(e.value as string | null)}
            placeholder={labels.locationPlaceholder}
            showClear
            className="w-full"
          />
        </FormField>

        <FormField label={labels.services} htmlFor="edit-staff-services">
          <MultiSelect
            inputId="edit-staff-services"
            value={selectedServices}
            options={services}
            onChange={(e) => setSelectedServices(e.value as string[])}
            placeholder={labels.servicesPlaceholder}
            display="chip"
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
