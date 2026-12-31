"use client";

import { useRouter } from "next/navigation";
import { Calendar } from "@/lib/primereact";
import type { FormEvent } from "@/lib/primereact";
import { configurePrimeReactEs } from "@/lib/primereact-locale";

// El locale "es" debe existir también durante el render en el servidor: el
// PrimeProvider lo registra en un useEffect (solo cliente) y la reserva
// pública fallaba con 500 ("firstDayOfWeek option is not found").
configurePrimeReactEs();

interface DatePickerProps {
  slug: string;
  locationSlug: string;
  serviceId: string;
  staffId: string;
  locationId: string;
  selectedDate: string; // YYYY-MM-DD
}

export function DatePicker({
  slug,
  locationSlug,
  serviceId,
  staffId,
  locationId,
  selectedDate,
}: DatePickerProps) {
  const router = useRouter();

  // Initialise from the server-provided date string
  const value = selectedDate ? new Date(`${selectedDate}T12:00:00`) : new Date();

  function handleChange(e: FormEvent<Date | null>) {
    if (!(e.value instanceof Date)) return;
    const y = e.value.getFullYear();
    const m = String(e.value.getMonth() + 1).padStart(2, "0");
    const d = String(e.value.getDate()).padStart(2, "0");
    const dateStr = `${y}-${m}-${d}`;
    router.push(
      `/book/${slug}/${locationSlug}?step=slot&service=${serviceId}&staff=${staffId}&date=${dateStr}&locationId=${locationId}`,
    );
  }

  return (
    <Calendar
      value={value}
      onChange={handleChange}
      inline
      minDate={new Date()}
      locale="es"
    />
  );
}
