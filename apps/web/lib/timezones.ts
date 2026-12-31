// Zonas horarias soportadas para sedes (CO + expansión USA/LATAM).
// value = IANA timezone; label = nombre legible para el selector.
export const SUPPORTED_TIMEZONES: { label: string; value: string }[] = [
  { label: "Colombia (Bogotá) — GMT-5", value: "America/Bogota" },
  { label: "México (CDMX) — GMT-6", value: "America/Mexico_City" },
  { label: "USA Este (Miami / New York) — GMT-5/-4", value: "America/New_York" },
  { label: "USA Central (Chicago / Dallas) — GMT-6/-5", value: "America/Chicago" },
  { label: "USA Montaña (Denver) — GMT-7/-6", value: "America/Denver" },
  { label: "USA Pacífico (Los Ángeles) — GMT-8/-7", value: "America/Los_Angeles" },
  { label: "Argentina (Buenos Aires) — GMT-3", value: "America/Argentina/Buenos_Aires" },
  { label: "Chile (Santiago) — GMT-4/-3", value: "America/Santiago" },
  { label: "Perú (Lima) — GMT-5", value: "America/Lima" },
  { label: "España (Madrid) — GMT+1/+2", value: "Europe/Madrid" },
];

export const DEFAULT_TIMEZONE = "America/Bogota";

const VALID = new Set(SUPPORTED_TIMEZONES.map((t) => t.value));
export function isSupportedTimezone(tz: string | null | undefined): boolean {
  return !!tz && VALID.has(tz);
}
