import "server-only";
import { db, clients } from "@vitalsync/db";
import { and, eq, or } from "drizzle-orm";

export interface ClientResult {
  clientId: string;
  name: string;
  isNew: boolean;
}

export async function findOrCreateClient(params: {
  tenantId: string;
  jid: string; // JID de WhatsApp (puede ser @lid, no expone el número real)
  name: string;
  contactPhone?: string; // número real que el cliente proporcionó en el chat
}): Promise<ClientResult> {
  const { tenantId, jid, name, contactPhone } = params;

  // Dígitos del JID (fallback si el cliente no da un número real).
  const jidDigits = jid.split("@")[0]!.replace(/\D/g, "");
  // Número de contacto: el que dio el cliente, normalizado a dígitos.
  const provided = contactPhone ? contactPhone.replace(/\D/g, "") : "";
  const phoneToStore = provided.length >= 7 ? provided : jidDigits;

  // Buscar por el número provisto o por el JID
  const existing = await db.query.clients.findFirst({
    where: and(
      eq(clients.tenantId, tenantId),
      or(eq(clients.phone, phoneToStore), eq(clients.phone, jidDigits)),
    ),
    columns: { id: true, name: true, phone: true },
  });

  if (existing) {
    // Si el cliente ya existía pero ahora dio un número real, actualizarlo.
    if (provided.length >= 7 && existing.phone !== provided) {
      await db.update(clients).set({ phone: provided }).where(eq(clients.id, existing.id));
    }
    return { clientId: existing.id, name: existing.name, isNew: false };
  }

  const [created] = await db
    .insert(clients)
    .values({
      tenantId,
      name: name.trim(),
      phone: phoneToStore,
      firstVisitAt: new Date(),
    })
    .returning({ id: clients.id, name: clients.name });

  return { clientId: created!.id, name: created!.name, isNew: true };
}

export const findOrCreateClientTool = {
  name: "find_or_create_client" as const,
  description:
    "Busca o registra al cliente. Llámalo antes de crear la cita para obtener el client_id. Pasa el nombre y, si el cliente lo proporcionó, su número de contacto.",
  input_schema: {
    type: "object" as const,
    properties: {
      name: {
        type: "string",
        description: "Nombre completo del cliente tal como lo indicó",
      },
      contact_phone: {
        type: "string",
        description: "Número de teléfono que el cliente dio en el chat (ej: 3001234567). Omítelo si no lo ha dado.",
      },
    },
    required: ["name"],
  },
};
