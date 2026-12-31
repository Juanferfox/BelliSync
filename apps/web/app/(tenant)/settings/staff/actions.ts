"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, staff, staffServices, services, staffGoogleSettings } from "@vitalsync/db";
import { eq, and, inArray, isNull } from "drizzle-orm";
import { staffSchema } from "@/lib/schemas/staff";
import { requireActiveMembership } from "@/lib/require-membership";
import { signOAuthState } from "@/lib/oauth-state";
import { getTenantSubscription } from "@/lib/subscription";
import { getPlanLimits, checkPlanLimit } from "@/lib/entitlements";

export async function createStaff(formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const parsed = staffSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") || null,
    phone: formData.get("phone") || null,
    color: formData.get("color") || null,
    locationId: formData.get("locationId") || null,
    serviceIds: formData.getAll("serviceIds") as string[],
    isActive: formData.get("isActive") !== "false",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  // Tope de staff según el plan.
  const sub = await getTenantSubscription(ctx.tenantId);
  const current = await db.$count(
    staff,
    and(eq(staff.tenantId, ctx.tenantId), isNull(staff.deletedAt)),
  );
  try {
    checkPlanLimit(current, getPlanLimits(sub?.plan).staff, "miembro del staff");
  } catch (e) {
    return { error: (e as Error).message };
  }

  // serviceIds is a Zod-level field, not a DB column — must exclude before insert.
  const { serviceIds, ...staffData } = parsed.data;
  const [s] = await db
    .insert(staff)
    .values({ ...staffData, tenantId: ctx.tenantId })
    .returning({ id: staff.id });

  if (s && serviceIds.length > 0) {
    // Only insert serviceIds that actually belong to this tenant
    const ownedServices = await db
      .select({ id: services.id })
      .from(services)
      .where(and(inArray(services.id, serviceIds), eq(services.tenantId, ctx.tenantId)));
    const validServiceIds = ownedServices.map((sv) => sv.id);

    if (validServiceIds.length > 0) {
      await db.insert(staffServices).values(
        validServiceIds.map((sid) => ({ staffId: s.id, serviceId: sid })),
      );
    }
  }

  revalidatePath("/settings/staff");
}

export async function updateStaff(id: string, formData: FormData) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const parsed = staffSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email") || null,
    phone: formData.get("phone") || null,
    color: formData.get("color") || null,
    locationId: formData.get("locationId") || null,
    serviceIds: formData.getAll("serviceIds") as string[],
    isActive: formData.get("isActive") !== "false",
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const { serviceIds, ...data } = parsed.data;

  // Verify staff belongs to this tenant before touching join table — otherwise
  // an attacker with another tenant's staffId could wipe its staffServices rows.
  const owned = await db.query.staff.findFirst({
    where: and(eq(staff.id, id), eq(staff.tenantId, ctx.tenantId)),
    columns: { id: true },
  });
  if (!owned) return { error: "Staff not found" };

  await db.update(staff).set(data).where(and(eq(staff.id, id), eq(staff.tenantId, ctx.tenantId)));

  await db.delete(staffServices).where(eq(staffServices.staffId, id));
  if (serviceIds.length > 0) {
    // Only insert serviceIds that actually belong to this tenant
    const ownedServices = await db
      .select({ id: services.id })
      .from(services)
      .where(and(inArray(services.id, serviceIds), eq(services.tenantId, ctx.tenantId)));
    const validServiceIds = ownedServices.map((sv) => sv.id);

    if (validServiceIds.length > 0) {
      await db.insert(staffServices).values(
        validServiceIds.map((sid) => ({ staffId: id, serviceId: sid })),
      );
    }
  }

  revalidatePath("/settings/staff");
}

export async function deleteStaff(id: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return { error: "Forbidden" };

  const owned = await db.query.staff.findFirst({
    where: and(eq(staff.id, id), eq(staff.tenantId, ctx.tenantId)),
    columns: { id: true },
  });
  if (!owned) return { error: "Staff not found" };

  await db
    .update(staff)
    .set({ deletedAt: new Date() })
    .where(and(eq(staff.id, id), eq(staff.tenantId, ctx.tenantId)));
  revalidatePath("/settings/staff");
}

// ─── Google Calendar por profesional ─────────────────────────────────────────

const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";

/** Scope mínimo: solo eventos de calendario + email informativo. */
const CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/userinfo.email",
].join(" ");

function googleCallbackUrl(): string {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "https://vitalsyncapp.cloud";
  return `${base.replace(/\/$/, "")}/api/google/oauth/callback`;
}

/**
 * Inicia el OAuth de Google Calendar para un profesional. El `state` lleva el
 * prefijo "cal:" para que el callback compartido distinga este flujo del de
 * Drive (tenant).
 */
export async function startStaffGoogleCalendarConnect(
  staffId: string,
): Promise<{ error: string } | void> {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  const owned = await db.query.staff.findFirst({
    where: and(eq(staff.id, staffId), eq(staff.tenantId, member.tenantId)),
    columns: { id: true },
  });
  if (!owned) return { error: "Staff not found" };

  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return {
      error:
        "La integración con Google aún no está habilitada. Falta configurar GOOGLE_CLIENT_ID.",
    };
  }

  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", googleCallbackUrl());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", CALENDAR_SCOPES);
  url.searchParams.set("access_type", "offline"); // refresh_token
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", signOAuthState({ kind: "gcal", tenantId: member.tenantId, userId: member.userId, staffId }));

  redirect(url.toString());
}

/** Desconecta el Google Calendar del profesional (solo borra los tokens). */
export async function disconnectStaffGoogleCalendar(staffId: string) {
  const member = await requireActiveMembership();
  if (!member) return { error: "Unauthorized" };
  if (!["owner", "admin"].includes(member.role)) return { error: "Forbidden" };

  await db
    .delete(staffGoogleSettings)
    .where(
      and(
        eq(staffGoogleSettings.staffId, staffId),
        eq(staffGoogleSettings.tenantId, member.tenantId),
      ),
    );

  revalidatePath("/settings/staff");
  return { success: true };
}
