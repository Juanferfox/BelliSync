"use client";

import { useEffect, useState } from "react";
import { Dropdown } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { fetchClientPackageSessions } from "@/app/(tenant)/calendar/package-actions";
import type { BookablePackageSession } from "@/lib/booking/package-sessions";

export function PackageSessionPicker({ clientId, value, onChange, disabled = false }: {
  clientId: string | null; value: BookablePackageSession | null;
  onChange: (session: BookablePackageSession | null) => void; disabled?: boolean;
}) {
  const [sessions, setSessions] = useState<BookablePackageSession[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    setSessions([]); setError(null);
    if (!clientId) { setLoading(false); return; }
    setLoading(true);
    fetchClientPackageSessions(clientId).then((result) => {
      if (!current) return;
      if ("error" in result) setError(result.error);
      else setSessions(result.sessions);
    }).catch(() => { if (current) setError("No se pudieron cargar los paquetes. Intenta de nuevo."); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [clientId]);
  return <FormField label="Paquete del cliente / sesión" htmlFor="booking-package-session">
    <Dropdown inputId="booking-package-session" value={value?.id ?? null}
      options={sessions.map((session) => ({ value: session.id,
        label: `${session.packageName} · ${session.serviceName} · sesión ${session.sessionNumber} de ${session.totalSessions}` }))}
      onChange={(e) => onChange(sessions.find((session) => session.id === e.value) ?? null)}
      placeholder={!clientId ? "Primero selecciona un cliente" : loading ? "Cargando paquetes..." : "Sin paquete (servicio individual)"}
      showClear filter disabled={disabled || loading || !clientId} className="w-full" />
    {clientId && !loading && !error && sessions.length === 0 && <p className="m-0 mt-1 text-xs text-color-secondary">Este cliente no tiene sesiones pendientes disponibles para agendar.</p>}
    {value && <>
      <p className="m-0 mt-1 text-sm font-medium">Sesión {value.sessionNumber} de {value.totalSessions} · {value.packageName}</p>
      <p className="m-0 mt-1 text-xs text-color-secondary">La cita quedará vinculada a esta sesión. Se marcará realizada al completar la cita.</p>
    </>}
    {error && <p role="alert" className="m-0 mt-1 text-xs text-red-600">{error}</p>}
  </FormField>;
}
