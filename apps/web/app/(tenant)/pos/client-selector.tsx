"use client";

import { useState, useTransition } from "react";
import { Dropdown } from "@/lib/primereact";
import { assignClientToOrder } from "./actions";

interface ClientOption {
  id: string;
  name: string;
  phone: string | null;
}

interface Props {
  orderId: string;
  clients: ClientOption[];
  currentClientId: string | null;
}

export function ClientSelector({ orderId, clients, currentClientId }: Props) {
  const [value, setValue] = useState<string | null>(currentClientId);
  const [pending, startTransition] = useTransition();

  const options = [
    { label: "Sin cliente", value: null },
    ...clients.map((c) => ({
      label: c.phone ? `${c.name} · ${c.phone}` : c.name,
      value: c.id,
    })),
  ];

  function handleChange(newVal: string | null) {
    setValue(newVal);
    startTransition(async () => {
      await assignClientToOrder(orderId, newVal);
    });
  }

  return (
    <div className="flex flex-column gap-1">
      <label className="text-xs font-semibold text-color-secondary">Cliente</label>
      <Dropdown
        value={value}
        options={options}
        onChange={(e) => handleChange(e.value)}
        placeholder="Buscar cliente…"
        filter
        filterPlaceholder="Nombre o teléfono"
        showClear
        disabled={pending}
        className="w-full text-sm"
        pt={{ root: { className: "rounded-xl" } }}
      />
    </div>
  );
}
