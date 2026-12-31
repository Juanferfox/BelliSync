"use client";

import { useRef, useState } from "react";
import { Button, ConfirmDialog } from "@/lib/primereact";

type Props = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onConfirm: () => any;
  label?: string;
  message?: string;
  loading?: boolean;
};

export function ConfirmDeleteButton({
  onConfirm,
  label = "Eliminar",
  message = "¿Estás seguro de que deseas eliminar este registro? Esta acción no se puede deshacer.",
  loading = false,
}: Props) {
  const [visible, setVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setDeleting(true);
    setError(null);
    try {
      const res = await onConfirm();
      if (res && typeof res === "object" && "error" in res && typeof res.error === "string") {
        setError(res.error);
        return;
      }
      setVisible(false);
    } finally {
      setDeleting(false);
    }
  };

  // Sin etiqueta = botón de solo ícono: se compacta a 36px para no dominar
  // filas densas (PrimeReact le da 3rem por defecto).
  const iconOnly = label === "";

  return (
    <>
      <Button
        outlined
        size="small"
        severity="danger"
        icon="pi pi-trash"
        label={label}
        aria-label={iconOnly ? "Eliminar" : undefined}
        tooltip={iconOnly ? "Eliminar" : undefined}
        tooltipOptions={{ position: "top", className: "text-xs whitespace-nowrap" }}
        className={iconOnly ? "size-9!! p-0!" : undefined}
        disabled={loading || deleting}
        onClick={() => { setError(null); setVisible(true); }}
      />

      <ConfirmDialog
        visible={visible}
        onHide={() => { setVisible(false); setError(null); }}
        message={
          error ? (
            <span className="text-red-600">{error}</span>
          ) : (
            message
          )
        }
        header="Confirmar eliminación"
        icon="pi pi-exclamation-triangle"
        acceptClassName="p-button-danger"
        acceptLabel={error ? "Cerrar" : deleting ? "Eliminando..." : "Sí, eliminar"}
        rejectLabel="Cancelar"
        accept={error ? () => { setVisible(false); setError(null); } : handleConfirm}
        reject={() => { setVisible(false); setError(null); }}
        pt={{
          root: { className: "rounded-[24px] overflow-hidden" },
          header: { className: "pb-2" },
          message: { className: "text-sm" },
          rejectButton: error ? { root: { className: "hidden" } } : undefined,
        }}
      />
    </>
  );
}
