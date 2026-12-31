"use client";

import { useState, useTransition } from "react";
import { Button, InputText } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { createServiceCategory, deleteServiceCategory } from "./actions";

export interface CategoryRow {
  id: string;
  name: string;
}

/**
 * Gestión de categorías de servicios (opcional). Permite crear y eliminar
 * categorías; al eliminar, los servicios que la usaban quedan sin categoría.
 */
export function CategoryManager({
  categories,
  labels,
}: {
  categories: CategoryRow[];
  labels: { add: string; placeholder: string; empty: string; delete: string };
}) {
  const [name, setName] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const onAdd = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const value = name.trim();
    if (!value) return;
    const fd = new FormData();
    fd.set("name", value);
    startTransition(async () => {
      const res = await createServiceCategory(fd);
      if (res && "error" in res) {
        setError(typeof res.error === "string" ? res.error : "Error al guardar");
        return;
      }
      setName("");
    });
  };

  return (
    <div className="grid! gap-3">
      <form onSubmit={onAdd} className="flex items-end gap-2">
        <div className="flex-1">
          <FormField label={labels.add} htmlFor="new-category">
            <InputText
              id="new-category"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              placeholder={labels.placeholder}
              className="w-full"
            />
          </FormField>
        </div>
        <Button type="submit" icon="pi pi-plus" loading={pending} disabled={pending || !name.trim()} />
      </form>

      {error && <p className="m-0 text-sm text-red-600">{error}</p>}

      {categories.length === 0 ? (
        <p className="m-0 text-sm text-color-secondary">{labels.empty}</p>
      ) : (
        <ul className="m-0 flex flex-wrap gap-2 p-0">
          {categories.map((c) => (
            <li
              key={c.id}
              className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3 py-1.5"
            >
              <span className="text-sm font-medium">{c.name}</span>
              <ConfirmDeleteButton onConfirm={() => deleteServiceCategory(c.id)} label={labels.delete} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
