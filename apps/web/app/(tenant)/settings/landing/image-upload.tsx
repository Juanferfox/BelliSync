"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/lib/primereact";
import { uploadLandingImage } from "./actions";

/**
 * Subida de imagen para la landing: el dueño elige un archivo normal y el
 * sistema lo guarda una vez en el storage público (R2) y devuelve la URL.
 * `value` es la URL actual (o vacío); `onChange` recibe la nueva URL o null.
 */
export function ImageUpload({
  value,
  onChange,
  label = "Imagen",
  aspect = "16 / 9",
}: {
  value: string;
  onChange: (url: string) => void;
  label?: string;
  aspect?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite re-subir el mismo archivo
    if (!file) return;
    setError(null);
    const fd = new FormData();
    fd.set("file", file);
    startTransition(async () => {
      const res = await uploadLandingImage(fd);
      if ("error" in res) setError(res.error);
      else onChange(res.url);
    });
  };

  return (
    <div className="grid! gap-2">
      <span className="text-xs font-medium">{label}</span>
      {value ? (
        <div className="relative overflow-hidden rounded-xl border border-border" style={{ aspectRatio: aspect, maxWidth: 320 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt={label} className="h-full w-full object-cover" />
        </div>
      ) : (
        <div className="grid place-items-center rounded-xl border border-dashed border-border bg-muted/20 text-xs text-color-secondary" style={{ aspectRatio: aspect, maxWidth: 320 }}>
          Sin imagen
        </div>
      )}

      <input ref={inputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={onPick} />
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="small"
          outlined
          icon={pending ? "pi pi-spin pi-spinner" : "pi pi-upload"}
          label={value ? "Cambiar imagen" : "Subir imagen"}
          disabled={pending}
          onClick={() => inputRef.current?.click()}
        />
        {value && (
          <Button type="button" size="small" outlined severity="secondary" icon="pi pi-times" label="Quitar" disabled={pending} onClick={() => onChange("")} />
        )}
      </div>
      <p className="m-0 text-[11px] text-color-secondary">PNG, JPG o WebP · máx 5 MB</p>
      {error && <p className="m-0 text-xs text-red-600">{error}</p>}
    </div>
  );
}
