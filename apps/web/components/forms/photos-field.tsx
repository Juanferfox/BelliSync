"use client";

import { useRef, useState } from "react";
import { Button, Dropdown, InputText } from "@/lib/primereact";
import type { PhotoRef } from "@/lib/form-schema";

const KIND_OPTIONS = [
  { label: "Antes", value: "before" },
  { label: "Después", value: "after" },
  { label: "Otra", value: "other" },
];

const ACCEPT = "image/png,image/jpeg";

/**
 * Fotos de seguimiento (antes / después). Los archivos van al bucket PRIVADO
 * de R2 — son datos clínicos — y se muestran con URLs firmadas temporales
 * servidas por `/api/forms/photo`.
 */
export function PhotosField({
  label,
  value,
  onChange,
  max = 12,
  disabled = false,
}: {
  label: string;
  value: PhotoRef[];
  onChange: (next: PhotoRef[]) => void;
  max?: number;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const photos = value ?? [];
  const full = photos.length >= max;

  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    setUploading(true);

    const slots = max - photos.length;
    const picked = Array.from(files).slice(0, slots);
    const added: PhotoRef[] = [];

    try {
      for (const file of picked) {
        if (!["image/png", "image/jpeg"].includes(file.type)) {
          setError("Usa fotos JPG o PNG para incluirlas en el PDF.");
          break;
        }
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/forms/photo", { method: "POST", body: fd });
        const json = (await res.json()) as { key?: string; error?: string };
        if (!res.ok || !json.key) {
          setError(json.error ?? "No se pudo subir la foto.");
          break;
        }
        added.push({
          key: json.key,
          // La primera mitad suele ser el "antes"; el usuario puede cambiarlo.
          kind: photos.length + added.length === 0 ? "before" : "other",
          caption: "",
          uploadedAt: new Date().toISOString(),
        });
      }
      if (added.length) onChange([...photos, ...added]);
    } catch {
      setError("No se pudo subir la foto. Revisa tu conexión.");
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const update = (idx: number, patch: Partial<PhotoRef>) => {
    onChange(photos.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const remove = (idx: number) => {
    onChange(photos.filter((_, i) => i !== idx));
  };

  return (
    <fieldset className="m-0 rounded-xl border border-border p-3">
      <legend className="px-1 text-xs font-medium">{label}</legend>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        disabled={disabled || uploading || full}
        multiple
        // Sin `capture`: en el celular el usuario elige entre cámara y galería.
        // Forzar la cámara impediría subir fotos tomadas antes de la sesión.
        className="hidden"
        onChange={(e) => void handleFiles(e.target.files)}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          outlined
          size="small"
          icon="pi pi-camera"
          label={uploading ? "Subiendo…" : "Agregar fotos"}
          disabled={disabled || uploading || full}
          onClick={() => inputRef.current?.click()}
        />
        <span className="text-xs text-color-secondary">
          {photos.length} / {max} · JPG o PNG hasta 8 MB
        </span>
      </div>

      {error && (
        <p className="mt-2 mb-0 text-xs text-red-600">{error}</p>
      )}

      {photos.length > 0 && (
        <div className="mt-3 grid! grid-cols-2! gap-3 sm:grid-cols-3! lg:grid-cols-4!">
          {photos.map((photo, idx) => (
            <div
              key={photo.key}
              className="flex flex-column gap-2 rounded-xl border border-border p-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/forms/photo?key=${encodeURIComponent(photo.key)}`}
                alt={photo.caption || `Foto ${idx + 1}`}
                className="h-32 w-full rounded-lg object-cover"
                loading="lazy"
              />
              <Dropdown
                value={photo.kind ?? "other"}
                options={KIND_OPTIONS}
                disabled={disabled}
                onChange={(e) => update(idx, { kind: e.value })}
                className="w-full"
              />
              <InputText
                value={photo.caption ?? ""}
                disabled={disabled}
                placeholder="Nota (zona, fecha…)"
                onChange={(e) => update(idx, { caption: e.target.value })}
                className="w-full"
              />
              <Button
                type="button"
                text
                size="small"
                severity="danger"
                icon="pi pi-trash"
                label="Quitar"
                disabled={disabled}
                onClick={() => remove(idx)}
              />
            </div>
          ))}
        </div>
      )}
    </fieldset>
  );
}
