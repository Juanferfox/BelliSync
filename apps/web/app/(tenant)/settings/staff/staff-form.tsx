"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button, InputText, MultiSelect, Dropdown } from "@/lib/primereact";
import { FormField, FormGrid } from "@/components/prime/form-layout";

type ActionFn = (fd: FormData) => Promise<{ error?: unknown } | void>;

export function StaffForm({
  action,
  services,
  locations,
  labels,
}: {
  action: ActionFn;
  services: { label: string; value: string }[];
  locations: { label: string; value: string }[];
  labels: {
    name: string;
    email: string;
    phone: string;
    location: string;
    locationPlaceholder: string;
    services: string;
    servicesPlaceholder: string;
    servicesEmpty: string;
    submit: string;
  };
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [locationId, setLocationId] = useState<string | null>(
    locations.length === 1 ? locations[0]!.value : null,
  );
  const [selectedServices, setSelectedServices] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr(null);
    const fd = new FormData();
    fd.set("name", name);
    if (email) fd.set("email", email);
    if (phone) fd.set("phone", phone);
    if (locationId) fd.set("locationId", locationId);
    for (const id of selectedServices) fd.append("serviceIds", id);

    startTransition(async () => {
      const res = await action(fd);
      if (res?.error) {
        setErr(typeof res.error === "string" ? res.error : "Error al guardar");
        return;
      }
      setName("");
      setEmail("");
      setPhone("");
      setLocationId(locations.length === 1 ? locations[0]!.value : null);
      setSelectedServices([]);
    });
  };

  return (
    <form onSubmit={onSubmit} className="grid! gap-3">
      <FormGrid variant="filters">
        <FormField label={labels.name} htmlFor="staff-name">
          <InputText
            id="staff-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full"
          />
        </FormField>
        <FormField label={labels.email} htmlFor="staff-email">
          <InputText
            id="staff-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full"
          />
        </FormField>
        <FormField label={labels.phone} htmlFor="staff-phone">
          <InputText
            id="staff-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full"
          />
        </FormField>
        <FormField label={labels.location} htmlFor="staff-location">
          <Dropdown
            inputId="staff-location"
            value={locationId}
            options={locations}
            onChange={(e) => setLocationId(e.value as string | null)}
            placeholder={labels.locationPlaceholder}
            showClear
            className="w-full"
          />
        </FormField>
      </FormGrid>

      <FormField label={labels.services} htmlFor="staff-services">
        {services.length === 0 ? (
          <p className="m-0 text-sm text-muted-foreground">
            {labels.servicesEmpty}{" "}
            <Link href="/settings/services" className="font-semibold text-primary">
              Crear servicio →
            </Link>
          </p>
        ) : (
          <MultiSelect
            inputId="staff-services"
            value={selectedServices}
            options={services}
            onChange={(e) => setSelectedServices(e.value as string[])}
            placeholder={labels.servicesPlaceholder}
            display="chip"
            filter
            className="w-full"
          />
        )}
      </FormField>

      {err && <p className="m-0 text-sm text-red-600">{err}</p>}

      <div className="flex justify-end align-items-center">
        <Button
          type="submit"
          loading={pending}
          disabled={pending || !name}
          className="w-full sm:w-auto ml-2 mt-2"
          label={labels.submit}
        />
      </div>
    </form>
  );
}
