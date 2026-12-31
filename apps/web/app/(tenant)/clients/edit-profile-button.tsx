"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/lib/primereact";
import { EditClientDialog, type ClientEditRow } from "./edit-client-dialog";

export function EditProfileButton({ client }: { client: ClientEditRow }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return <>
    <Button type="button" label="Editar perfil" icon="pi pi-pencil" outlined onClick={() => setOpen(true)} />
    {open && <EditClientDialog row={client} open onClose={() => { setOpen(false); router.refresh(); }}
      labels={{ title: "Editar cliente", name: "Nombre", email: "Email", phone: "Teléfono", tags: "Etiquetas", notes: "Notas", save: "Guardar", cancel: "Cancelar" }} />}
  </>;
}
