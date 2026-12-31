import { describe, expect, it } from "vitest";
import { confirmationMessage, reminder24hMessage, reminder2hMessage } from "../../../../packages/notifications/src/whatsapp/templates";

const info = { businessName: "Spa", clientName: "Cliente", serviceName: "Masaje", date: "10/10/2026", time: "9:00 am" };
describe("confirmación y recordatorios de paquetes", () => {
  for (const [name, template] of [["confirmación", confirmationMessage], ["24 horas", reminder24hMessage], ["2 horas", reminder2hMessage]] as const) {
    it(`${name}: incluye paquete y sesión sin cambiar el horario`, () => {
      const text = template({ ...info, packageName: "Plan de masajes", sessionNumber: 3 });
      expect(text).toContain("📦 *Paquete:* Plan de masajes");
      expect(text).toContain("🔢 *Sesión:* 3");
      expect(text).toContain("9:00 am");
    });
    it(`${name}: conserva los mensajes de servicios sin paquete`, () => {
      const text = template(info);
      expect(text).toContain("📋 *Servicio:* Masaje");
      expect(text).not.toContain("Paquete:");
      expect(text).not.toContain("Sesión:");
    });
  }
});
