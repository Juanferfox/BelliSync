import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db, users, accounts } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";

export async function POST() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Solo se limpia el flag si la contraseña de verdad cambió hace poco (la
  // pantalla de cambio llama aquí justo después de changePassword). Antes se
  // podía limpiar sin cambiar la clave temporal.
  const credential = await db.query.accounts.findFirst({
    where: and(eq(accounts.userId, session.user.id), eq(accounts.providerId, "credential")),
    columns: { updatedAt: true },
  });
  if (!credential || Date.now() - credential.updatedAt.getTime() > 10 * 60_000) {
    return NextResponse.json({ error: "Primero cambia tu contraseña" }, { status: 409 });
  }

  await db
    .update(users)
    .set({ mustChangePassword: false })
    .where(eq(users.id, session.user.id));

  return NextResponse.json({ ok: true });
}
