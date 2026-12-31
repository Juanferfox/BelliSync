"use client";

import { useState, useTransition } from "react";
import { Button, Card, InputText } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { updateBotName } from "./actions";

export function BotNameForm({ initialName }: { initialName: string }) {
  const [name, setName] = useState(initialName);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMsg(null);
    const fd = new FormData();
    fd.set("botName", name);
    startTransition(async () => {
      const res = await updateBotName(fd);
      if ("error" in res) setMsg({ type: "err", text: res.error });
      else setMsg({ type: "ok", text: "Nombre actualizado." });
    });
  };

  const preview = name.trim() || "VitalBot";

  return (
    <Card
      className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90 shadow-[0_10px_30px_rgba(0,0,0,0.04)]"
      pt={{ body: { className: "p-0" }, content: { className: "p-0" } }}
    >
      <div className="px-5 py-5">
        <h2 className="m-0 text-lg font-extrabold text-900">Nombre del asistente</h2>
        <p className="m-0 mt-1 text-sm text-color-secondary">
          Personaliza cómo se presenta tu asistente de WhatsApp ante los clientes.
        </p>
      </div>
      <form onSubmit={onSubmit} className="grid! gap-4 px-5 pb-5">
        <FormField label="Nombre" htmlFor="bot-name">
          <InputText
            id="bot-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="VitalBot"
            className="w-full sm:w-80"
          />
        </FormField>
        <p className="m-0 rounded-xl border border-border bg-muted/30 px-3 py-2 text-sm text-color-secondary">
          Vista previa: <span className="font-semibold text-900">¡Hola! 👋 Soy {preview}, el asistente de tu negocio.</span>
        </p>
        {msg && (
          <p className={`m-0 text-sm ${msg.type === "ok" ? "text-green-600" : "text-red-600"}`}>
            {msg.text}
          </p>
        )}
        <div>
          <Button type="submit" label="Guardar" icon="pi pi-check" loading={pending} disabled={pending} />
        </div>
      </form>
    </Card>
  );
}
