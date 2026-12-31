export type Country = {
  code: string;
  name: string;
  phoneCode: string;
};

export const COUNTRIES: Country[] = [
  { code: "CO", name: "Colombia", phoneCode: "+57" },
  { code: "US", name: "Estados Unidos", phoneCode: "+1" },
  { code: "MX", name: "México", phoneCode: "+52" },
  { code: "AR", name: "Argentina", phoneCode: "+54" },
  { code: "CL", name: "Chile", phoneCode: "+56" },
  { code: "PE", name: "Perú", phoneCode: "+51" },
  { code: "EC", name: "Ecuador", phoneCode: "+593" },
  { code: "VE", name: "Venezuela", phoneCode: "+58" },
  { code: "BR", name: "Brasil", phoneCode: "+55" },
  { code: "PA", name: "Panamá", phoneCode: "+507" },
  { code: "CR", name: "Costa Rica", phoneCode: "+506" },
  { code: "GT", name: "Guatemala", phoneCode: "+502" },
  { code: "HN", name: "Honduras", phoneCode: "+504" },
  { code: "SV", name: "El Salvador", phoneCode: "+503" },
  { code: "NI", name: "Nicaragua", phoneCode: "+505" },
  { code: "DO", name: "Rep. Dominicana", phoneCode: "+1" },
  { code: "BO", name: "Bolivia", phoneCode: "+591" },
  { code: "PY", name: "Paraguay", phoneCode: "+595" },
  { code: "UY", name: "Uruguay", phoneCode: "+598" },
  { code: "ES", name: "España", phoneCode: "+34" },
  { code: "CA", name: "Canadá", phoneCode: "+1" },
];

export function getPhoneCode(countryCode: string | null | undefined): string {
  return COUNTRIES.find((c) => c.code === countryCode)?.phoneCode ?? "+57";
}

/**
 * Teléfono para mostrar con indicativo, sin duplicarlo. Los teléfonos se
 * guardan en formato nacional ("3001234567"), pero los que crea el bot de
 * WhatsApp pueden venir ya con indicativo ("573001234567") o con "+".
 * Misma regla que `normalisePhone` en @vitalsync/notifications.
 */
export function formatPhoneDisplay(phone: string, countryCode: string | null | undefined): string {
  const trimmed = phone.trim();
  if (trimmed.startsWith("+")) return trimmed;
  const code = getPhoneCode(countryCode);
  const dial = code.replace("+", "");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.startsWith(dial) && digits.length > 10) return `${code} ${digits.slice(dial.length)}`;
  return `${code} ${trimmed}`;
}

/**
 * Nombre del país. Igual que `getPhoneCode`, cae en Colombia cuando el código
 * es desconocido o falta: es el mercado por defecto del producto y devolver el
 * código crudo ("ZZ") no le sirve a nadie en pantalla.
 */
export function getCountryName(countryCode: string | null | undefined): string {
  return (
    COUNTRIES.find((c) => c.code === countryCode)?.name ??
    COUNTRIES.find((c) => c.code === "CO")!.name
  );
}
