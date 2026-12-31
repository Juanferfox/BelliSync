"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, staff, availabilityRules } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";

const DAYS = [0, 1, 2, 3, 4, 5, 6];

export async function saveAvailability(staffId: string, formData: FormData): Promise<void> {
  const member = await requireActiveMembership();
  if (!member) return;
  const ctx = member;
  if (!["owner", "admin"].includes(ctx.role)) return; // Forbidden

  // Verify staff belongs to this tenant
  const staffRecord = await db.query.staff.findFirst({
    where: and(eq(staff.id, staffId), eq(staff.tenantId, ctx.tenantId)),
    columns: { id: true },
  });
  if (!staffRecord) return;

  // Build rows to insert
  const rows = DAYS.flatMap((day) => {
    const enabled = formData.get(`day_${day}_enabled`) === "on";
    if (!enabled) return [];
    const startTime = formData.get(`day_${day}_start`) as string | null;
    const endTime = formData.get(`day_${day}_end`) as string | null;
    if (!startTime || !endTime || startTime >= endTime) return [];
    return [{ tenantId: ctx.tenantId, staffId, dayOfWeek: day, startTime, endTime }];
  });

  // Replace all rules for this staff atomically
  await db.transaction(async (tx) => {
    await tx
      .delete(availabilityRules)
      .where(
        and(
          eq(availabilityRules.tenantId, ctx.tenantId),
          eq(availabilityRules.staffId, staffId),
        ),
      );
    if (rows.length > 0) {
      await tx.insert(availabilityRules).values(rows);
    }
  });

  revalidatePath(`/settings/staff/${staffId}/availability`);
  revalidatePath("/settings/staff");
  // Volver a la lista de staff después de guardar.
  redirect("/settings/staff");
}
