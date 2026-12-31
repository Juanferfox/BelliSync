"use client";

import { useState, useTransition } from "react";
import { Card, InputSwitch, Button } from "@/lib/primereact";
import { updateProductLanding } from "./actions";
import { ImageUpload } from "./image-upload";

interface ProductItem {
  id: string;
  name: string;
  active: boolean;
  priceLabel: string;
  featuredOnLanding: boolean;
  landingImageUrl: string | null;
}

function ProductRow({ item }: { item: ProductItem }) {
  const [featured, setFeatured] = useState(item.featuredOnLanding);
  const [imageUrl, setImageUrl] = useState(item.landingImageUrl ?? "");
  const [pending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);

  const persist = (nextFeatured: boolean) => {
    setSaved(false);
    startTransition(async () => {
      await updateProductLanding(item.id, {
        featured: nextFeatured,
        imageUrl: imageUrl || null,
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    });
  };

  return (
    <div className="grid! items-end gap-3 rounded-2xl border border-border/70 bg-card px-4 py-4 sm:grid-cols-[auto_1fr_auto]!">
      <label className="flex items-center gap-2 text-sm font-medium">
        <InputSwitch
          checked={featured}
          onChange={(e) => {
            const next = e.value ?? false;
            setFeatured(next);
            persist(next);
          }}
        />
        <span className="min-w-0">
          <span className="block font-bold text-900">{item.name}</span>
          <span className="block text-xs text-color-secondary">{item.priceLabel}</span>
        </span>
      </label>
      <ImageUpload value={imageUrl} onChange={setImageUrl} label="Imagen del producto" aspect="4 / 3" />
      <Button
        type="button"
        label={saved ? "Guardado" : "Guardar"}
        icon={saved ? "pi pi-check" : "pi pi-save"}
        severity={saved ? "success" : undefined}
        outlined
        loading={pending}
        onClick={() => persist(featured)}
      />
    </div>
  );
}

export function ProductFeatureManager({ items }: { items: ProductItem[] }) {
  return (
    <Card
      className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90"
      pt={{ body: { className: "p-0" }, content: { className: "p-0" } }}
    >
      <div className="border-b border-border/70 px-5 py-5">
        <h2 className="m-0 text-lg font-extrabold text-900">Productos más vendidos</h2>
        <p className="m-0 mt-1 text-sm text-color-secondary">
          Marca los productos que quieras destacar en el slider de la portada. Sube una imagen atractiva de cada uno.
        </p>
      </div>
      <div className="grid! gap-3 px-5 py-5">
        {items.length === 0 ? (
          <p className="m-0 text-sm text-color-secondary">
            No tienes productos registrados. Créalos en POS → Productos.
          </p>
        ) : (
          items.map((item) => <ProductRow key={item.id} item={item} />)
        )}
      </div>
    </Card>
  );
}
