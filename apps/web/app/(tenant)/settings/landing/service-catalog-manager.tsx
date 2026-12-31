"use client";

import { useState, useTransition } from "react";
import { Card, InputText, InputSwitch, Button } from "@/lib/primereact";
import { updateServiceLanding } from "./actions";
import { ImageUpload } from "./image-upload";

interface ServiceItem {
  id: string;
  name: string;
  isActive: boolean;
  priceLabel: string;
  durationMinutes: number;
  description: string | null;
  publishedOnLanding: boolean;
  landingImageUrl: string | null;
  landingSortOrder: number;
}

function ServiceRow({ item }: { item: ServiceItem }) {
  const [published, setPublished] = useState(item.publishedOnLanding);
  const [imageUrl, setImageUrl] = useState(item.landingImageUrl ?? "");
  const [sortOrder, setSortOrder] = useState(String(item.landingSortOrder));
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  const persist = (nextPublished: boolean) => {
    setSaved(false);
    startTransition(async () => {
      await updateServiceLanding(item.id, {
        published: nextPublished,
        imageUrl: imageUrl || null,
        sortOrder: Number(sortOrder) || 0,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    });
  };

  const hasDescription = !!item.description && item.description.trim().length > 0;

  return (
    <div className="grid! gap-3 rounded-2xl border border-border/70 bg-card px-4 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="m-0 font-bold text-900">
            {item.name}
            {!item.isActive && (
              <span className="ml-2 rounded bg-muted px-2 py-0.5 text-xs font-normal text-color-secondary">
                inactivo
              </span>
            )}
          </p>
          <p className="m-0 mt-0.5 text-xs text-color-secondary">
            {item.priceLabel} · {item.durationMinutes} min
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <InputSwitch
            checked={published}
            onChange={(e) => {
              const next = e.value ?? false;
              setPublished(next);
              persist(next);
            }}
          />
          {published ? "En la landing" : "Oculto"}
        </label>
      </div>

      {/* Estado de la descripción */}
      {!hasDescription ? (
        <p className="m-0 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          ⚠️ Este servicio no tiene descripción. Agrégala en{" "}
          <strong>Ajustes → Servicios</strong> para que el cliente vea de qué se trata al desplegarlo en el catálogo.
        </p>
      ) : (
        <p className="m-0 line-clamp-2 rounded-lg bg-muted/30 px-3 py-2 text-xs text-color-secondary">
          {item.description}
        </p>
      )}

      <ImageUpload value={imageUrl} onChange={setImageUrl} label="Imagen del servicio" aspect="1 / 1" />

      <div className="grid! items-end gap-3 sm:grid-cols-[auto_auto]!">
        <label className="grid! gap-1 text-xs font-medium">
          Orden
          <InputText
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value.replace(/[^0-9]/g, ""))}
            inputMode="numeric"
            className="w-20"
          />
        </label>
        <Button
          type="button"
          label={saved ? "Guardado" : "Guardar"}
          icon={saved ? "pi pi-check" : "pi pi-save"}
          severity={saved ? "success" : undefined}
          outlined
          loading={pending}
          onClick={() => persist(published)}
        />
      </div>
    </div>
  );
}

export function ServiceCatalogManager({ items }: { items: ServiceItem[] }) {
  return (
    <Card
      className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90"
      pt={{ body: { className: "p-0" }, content: { className: "p-0" } }}
    >
      <div className="border-b border-border/70 px-5 py-5">
        <h2 className="m-0 text-lg font-extrabold text-900">Catálogo de servicios</h2>
        <p className="m-0 mt-1 text-sm text-color-secondary">
          Activa el interruptor de cada servicio que quieras mostrar en la landing. En el catálogo público aparecerán con su nombre, precio y, al desplegar, su descripción y duración.
        </p>
      </div>

      {/* Instrucciones de cómo escribir descripciones */}
      <div className="m-5 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-3">
        <p className="m-0 text-sm font-bold text-900">Cómo escribir una buena descripción</p>
        <ul className="m-0 mt-2 grid! gap-1 pl-4 text-xs text-color-secondary">
          <li>Explica <strong>qué incluye</strong> el servicio y el beneficio para el cliente (2–4 líneas).</li>
          <li>Evita tecnicismos; escribe como le hablarías a un cliente nuevo.</li>
          <li>No repitas el precio ni la duración: ya se muestran automáticamente.</li>
          <li>La descripción se edita en <strong>Ajustes → Servicios</strong> (campo “Descripción”).</li>
        </ul>
      </div>

      <div className="grid! gap-3 px-5 pb-5">
        {items.length === 0 ? (
          <p className="m-0 text-sm text-color-secondary">
            Aún no tienes servicios. Créalos en Ajustes → Servicios y vuelve aquí para publicarlos.
          </p>
        ) : (
          items.map((item) => <ServiceRow key={item.id} item={item} />)
        )}
      </div>
    </Card>
  );
}
