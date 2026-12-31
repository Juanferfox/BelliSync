"use client";

import { useState, useTransition } from "react";
import { Button, Dialog, InputText, InputTextarea } from "@/lib/primereact";
import { PrimeCalendarControlled } from "@/components/prime/calendar-fields";
import { FormField } from "@/components/prime/form-layout";
import { createClient, updateClient } from "./actions";
import { COUNTRIES, getPhoneCode } from "@/lib/countries";

export type ClientEditRow = {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  dob: string | null;
  tags: string[];
  notes: string | null;
  documentId: string | null;
  address: string | null;
  city: string | null;
  neighborhood: string | null;
  department: string | null;
  country: string | null;
};

export function EditClientDialog({
  row,
  open,
  onClose,
  labels,
  onCreated,
}: {
  row: ClientEditRow;
  open: boolean;
  onClose: () => void;
  onCreated?: (client: { id: string; name: string; phone: string | null }) => void;
  labels: {
    title: string;
    name: string;
    email: string;
    phone: string;
    tags: string;
    notes: string;
    save: string;
    cancel: string;
  };
}) {
  const [name, setName] = useState(row.name);
  const [email, setEmail] = useState(row.email ?? "");
  const [phone, setPhone] = useState(row.phone ?? "");
  const [dob, setDob] = useState(row.dob ?? "");
  const [tags, setTags] = useState((row.tags ?? []).join(", "));
  const [notes, setNotes] = useState(row.notes ?? "");
  const [documentId, setDocumentId] = useState(row.documentId ?? "");
  const [address, setAddress] = useState(row.address ?? "");
  const [city, setCity] = useState(row.city ?? "");
  const [neighborhood, setNeighborhood] = useState(row.neighborhood ?? "");
  const [department, setDepartment] = useState(row.department ?? "");
  const [country, setCountry] = useState(row.country ?? "CO");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const phoneCode = getPhoneCode(country);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("name", name);
    if (email) fd.set("email", email);
    if (phone) fd.set("phone", phone);
    if (dob) fd.set("dob", dob);
    fd.set("tags", tags);
    if (notes) fd.set("notes", notes);
    if (documentId) fd.set("documentId", documentId);
    if (address) fd.set("address", address);
    if (city) fd.set("city", city);
    if (neighborhood) fd.set("neighborhood", neighborhood);
    if (department) fd.set("department", department);
    fd.set("country", country);

    startTransition(async () => {
      if (onCreated) {
        const res = await createClient(fd);
        if ("error" in res) {
          setError(typeof res.error === "string" ? res.error : "Revisa los datos del cliente");
          return;
        }
        onCreated(res.client);
      } else {
        const res = await updateClient(row.id, fd);
        if (res && "error" in res) {
          setError(typeof res.error === "string" ? res.error : "Error al guardar");
          return;
        }
      }
      onClose();
    });
  };

  return (
    <Dialog
      header={labels.title}
      visible={open}
      onHide={onClose}
      style={{ width: "640px", maxWidth: "95vw" }}
      pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
    >
      <form onSubmit={onSubmit} className="grid! grid-cols-1! gap-4">
        {/* Nombre */}
        <FormField label={`${labels.name} *`} htmlFor="edit-client-name">
          <InputText
            id="edit-client-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="w-full"
          />
        </FormField>

        {/* Documento + País */}
        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label={`N° Documento${onCreated ? " *" : ""}`} htmlFor="edit-client-doc">
            <InputText
              id="edit-client-doc"
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
              required={!!onCreated}
              className="w-full"
            />
          </FormField>
          <FormField label="País *" htmlFor="edit-client-country">
            <select
              id="edit-client-country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              required
              className="w-full h-[51px] rounded border border-[hsl(var(--border))] bg-white px-3 text-sm text-[hsl(var(--foreground))] focus:outline-none focus:ring-2 focus:ring-[hsl(var(--ring))]"
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.phoneCode})
                </option>
              ))}
            </select>
          </FormField>
        </div>

        {/* Teléfono con indicativo reactivo */}
        <FormField label={`${labels.phone} — indicativo: ${phoneCode}`} htmlFor="edit-client-phone">
          <InputText
            id="edit-client-phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={`ej. 3001234567`}
            className="w-full"
          />
        </FormField>

        {/* Email + Fecha nacimiento */}
        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label={labels.email} htmlFor="edit-client-email">
            <InputText
              id="edit-client-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full"
            />
          </FormField>
          <FormField label="Fecha de nacimiento" htmlFor="edit-client-dob">
            <PrimeCalendarControlled
              value={dob || null}
              onChange={setDob}
              maxDate={new Date()}
            />
          </FormField>
        </div>

        {/* Ciudad + Departamento */}
        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label={`Ciudad${onCreated ? " *" : ""}`} htmlFor="edit-client-city">
            <InputText
              id="edit-client-city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required={!!onCreated}
              className="w-full"
            />
          </FormField>
          <FormField label={`Departamento${onCreated ? " *" : ""}`} htmlFor="edit-client-dept">
            <InputText
              id="edit-client-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              required={!!onCreated}
              className="w-full"
            />
          </FormField>
        </div>

        {/* Barrio + Dirección */}
        <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
          <FormField label="Barrio (opcional)" htmlFor="edit-client-barrio">
            <InputText
              id="edit-client-barrio"
              value={neighborhood}
              onChange={(e) => setNeighborhood(e.target.value)}
              className="w-full"
            />
          </FormField>
          <FormField label="Dirección (opcional)" htmlFor="edit-client-address">
            <InputText
              id="edit-client-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full"
            />
          </FormField>
        </div>

        {/* Etiquetas */}
        <FormField label={labels.tags} htmlFor="edit-client-tags">
          <InputText
            id="edit-client-tags"
            value={tags}
            onChange={(e) => setTags(e.target.value)}
            placeholder="VIP, frecuente, ..."
            className="w-full"
          />
        </FormField>

        {/* Notas */}
        <FormField label={labels.notes} htmlFor="edit-client-notes">
          <InputTextarea
            id="edit-client-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="w-full"
          />
        </FormField>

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
