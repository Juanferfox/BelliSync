"use client";

import { useState } from "react";
import { Button, Dropdown } from "@/lib/primereact";
import { EditClientDialog, type ClientEditRow } from "@/app/(tenant)/clients/edit-client-dialog";

export type BookingClient = { id: string; name: string; phone: string | null };
const EMPTY_CLIENT: ClientEditRow = { id: "", name: "", email: null, phone: null, dob: null, tags: [], notes: null, documentId: null, address: null, city: null, neighborhood: null, department: null, country: "CO" };

export function BookingClientSelector({ clients, value, onChange, inputId, disabled = false }: {
  clients: BookingClient[]; value: string | null; onChange: (id: string | null) => void; inputId: string; disabled?: boolean;
}) {
  const [created, setCreated] = useState<BookingClient[]>([]);
  const [open, setOpen] = useState(false);
  const list = [...new Map([...clients, ...created].map((client) => [client.id, client])).values()];
  return <>
    <Dropdown inputId={inputId} value={value}
      options={list.map((client) => ({ label: `${client.name}${client.phone ? ` · ${client.phone}` : ""}`, value: client.id }))}
      onChange={(e) => onChange(e.value ?? null)} placeholder="Buscar cliente..." filter showClear disabled={disabled} className="w-full" />
    <Button type="button" label="Nuevo cliente" icon="pi pi-user-plus" text size="small" disabled={disabled}
      onClick={() => setOpen(true)} className="mt-1" />
    {value && !list.find((client) => client.id === value)?.phone && <p className="m-0 mt-1 text-xs text-color-secondary">Registra un teléfono en el perfil para enviar la confirmación por WhatsApp.</p>}
    {open && <EditClientDialog row={EMPTY_CLIENT} open onClose={() => setOpen(false)}
      onCreated={(client) => { setCreated((previous) => [...previous, client]); onChange(client.id); }}
      labels={{ title: "Nuevo cliente", name: "Nombre", email: "Email", phone: "Teléfono", tags: "Etiquetas", notes: "Notas", save: "Crear y seleccionar", cancel: "Cancelar" }} />}
  </>;
}
