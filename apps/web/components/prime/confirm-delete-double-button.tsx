"use client";

import { useState } from "react";
import { Button, Checkbox, Dialog } from "@/lib/primereact";

type Props = {
  /** Acción destructiva. Puede retornar `{ error }` para mostrar el error. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onConfirm: () => any;
  /** Texto del botón disparador. Si se omite, solo muestra el ícono. */
  label?: string;
  header?: string;
  message?: string;
  /** Texto del checkbox de confirmación (segunda verificación). */
  confirmText?: string;
  confirmLabel?: string;
  /** Botón disparador como ícono pequeño (para columnas de acciones). */
  iconOnly?: boolean;
  disabled?: boolean;
};

/**
 * Botón de eliminación con DOBLE verificación: primero abre un diálogo y luego
 * exige marcar una casilla de confirmación antes de habilitar el botón
 * destructivo. Pensado para borrados irreversibles (ventas, gastos, etc.).
 */
export function ConfirmDeleteDoubleButton({
  onConfirm,
  label = "Eliminar",
  header = "Confirmar eliminación",
  message = "Esta acción es permanente y no se puede deshacer.",
  confirmText = "Sí, confirmo que deseo eliminar este registro de forma permanente.",
  confirmLabel = "Eliminar definitivamente",
  iconOnly = false,
  disabled = false,
}: Props) {
  const [visible, setVisible] = useState(false);
  const [checked, setChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setVisible(false);
    setChecked(false);
    setError(null);
  };

  const handleConfirm = async () => {
    if (!checked) return;
    setDeleting(true);
    setError(null);
    try {
      const res = await onConfirm();
      if (res && typeof res === "object" && "error" in res && res.error) {
        setError(typeof res.error === "string" ? res.error : "No se pudo eliminar");
        setDeleting(false);
        return;
      }
      setDeleting(false);
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo eliminar");
      setDeleting(false);
    }
  };

  return (
    <>
      <Button
        outlined
        size="small"
        severity="danger"
        icon="pi pi-trash"
        label={iconOnly ? undefined : label}
        aria-label={label}
        disabled={disabled || deleting}
        onClick={() => setVisible(true)}
      />

      <Dialog
        header={header}
        visible={visible}
        onHide={close}
        style={{ width: "460px", maxWidth: "95vw" }}
        pt={{ root: { className: "rounded-[24px] overflow-hidden" } }}
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <i className="pi pi-exclamation-triangle mt-0.5 text-2xl text-red-500" />
            <p className="m-0 text-sm leading-6 text-color-secondary">{message}</p>
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-muted/30 px-3 py-3">
            <Checkbox
              checked={checked}
              onChange={(e) => setChecked(!!e.checked)}
              className="mt-0.5"
            />
            <span className="text-sm font-medium leading-5">{confirmText}</span>
          </label>

          {error && <p className="m-0 text-sm text-red-600">{error}</p>}

          <div className="mt-1 flex justify-end gap-2">
            <Button type="button" outlined label="Cancelar" onClick={close} disabled={deleting} />
            <Button
              type="button"
              severity="danger"
              icon="pi pi-trash"
              label={deleting ? "Eliminando..." : confirmLabel}
              disabled={!checked || deleting}
              loading={deleting}
              onClick={handleConfirm}
            />
          </div>
        </div>
      </Dialog>
    </>
  );
}
