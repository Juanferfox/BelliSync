import { addLocale, locale } from "@/lib/primereact";

export function configurePrimeReactEs() {
  addLocale("es", {
    firstDayOfWeek: 1,
    dayNames: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
    dayNamesShort: ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"],
    dayNamesMin: ["D", "L", "M", "X", "J", "V", "S"],
    monthNames: [
      "enero", "febrero", "marzo", "abril", "mayo", "junio",
      "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
    ],
    monthNamesShort: ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"],
    today: "Hoy",
    clear: "Limpiar",
    weekHeader: "Sem",
    emptyMessage: "No hay registros",
    emptyFilterMessage: "No hay resultados",
    apply: "Aplicar",
    cancel: "Cancelar",
    noFilter: "Sin filtro",
    matchAll: "Todos",
    matchAny: "Cualquiera",
    addRule: "Agregar regla",
    removeRule: "Quitar regla",
  });
  locale("es");
}
