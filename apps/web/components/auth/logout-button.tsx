"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/lib/primereact";
import { signOut } from "@/lib/auth-client";

/**
 * Cierre de sesión. Se usa en el panel del tenant (cabecera en escritorio,
 * cajón de navegación en móvil) y en el panel admin.
 *
 * `iconOnly` es para la cabecera de escritorio, donde no sobra ancho: mantiene
 * el `aria-label` y el `title` para que siga siendo identificable sin texto.
 *
 * Se usa `signOut` del cliente de better-auth y NO un `fetch` a mano: la versión
 * anterior hacía `fetch("/api/auth/sign-out", { method: "POST" })` sin cabecera
 * `Content-Type`, y better-auth respondía **415** — el botón del panel admin
 * nunca cerró sesión de verdad.
 *
 * El botón se bloquea mientras la petición está en vuelo: sin eso, dos clics
 * seguidos disparan dos sign-out y el segundo llega con la sesión ya cerrada.
 * `router.refresh()` hace falta además del push porque los layouts son server
 * components y conservarían en caché la sesión ya inválida.
 */
export default function LogoutButton({
  iconOnly = false,
  label = "Cerrar sesión",
  className,
}: {
  iconOnly?: boolean;
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  const logout = async () => {
    if (pending) return;
    setPending(true);
    try {
      await signOut();
    } catch {
      // Si la red falla igual mandamos al login: el layout revalida la sesión
      // en el servidor y, si sigue viva, devuelve al panel.
    }
    router.push("/sign-in");
    router.refresh();
  };

  return (
    <Button
      type="button"
      label={iconOnly ? undefined : label}
      icon="pi pi-sign-out"
      aria-label={label}
      title={label}
      severity="secondary"
      text
      loading={pending}
      onClick={logout}
      className={className ?? (iconOnly ? undefined : "w-full")}
    />
  );
}
