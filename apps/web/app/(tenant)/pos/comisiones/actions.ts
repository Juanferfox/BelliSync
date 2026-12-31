"use server";

import { revalidatePath } from "next/cache";
import { db, commissions, commissionPeriods } from "@vitalsync/db";
import { and, eq, isNull, gte, lte } from "drizzle-orm";
import { requireActiveMembership } from "@/lib/require-membership";

export async function createPeriod(formData: FormData): Promise<void> {
  const member = await requireActiveMembership();
  if (!member) return;
  if (!["owner", "admin"].includes(member.role)) return;
  const ctx = member;

  const startDate = formData.get("startDate") as string;
  const endDate = formData.get("endDate") as string;
  if (!startDate || !endDate) return;

  await db.insert(commissionPeriods).values({
    tenantId: ctx.tenantId,
    startDate: new Date(startDate),
    endDate: new Date(endDate),
  });

  revalidatePath("/pos/comisiones");
}

export async function closePeriod(periodId: string): Promise<void> {
  const member = await requireActiveMembership();
  if (!member) return;
  if (!["owner", "admin"].includes(member.role)) return;
  const ctx = member;

  // Verify period belongs to this tenant before touching it
  const period = await db.query.commissionPeriods.findFirst({
    where: and(eq(commissionPeriods.id, periodId), eq(commissionPeriods.tenantId, ctx.tenantId)),
    columns: { id: true },
  });
  if (!period) return;

  await db.transaction(async (tx) => {
    await tx
      .update(commissionPeriods)
      .set({ closedAt: new Date() })
      .where(and(eq(commissionPeriods.id, periodId), eq(commissionPeriods.tenantId, ctx.tenantId)));

    // Only mark this tenant's commissions as paid
    await tx
      .update(commissions)
      .set({ status: "paid" })
      .where(and(eq(commissions.periodId, periodId), eq(commissions.tenantId, ctx.tenantId)));
  });

  revalidatePath("/pos/comisiones");
}

export async function assignToPeriod(periodId: string): Promise<void> {
  const member = await requireActiveMembership();
  if (!member) return;
  if (!["owner", "admin"].includes(member.role)) return;
  const ctx = member;

  // Verify period belongs to this tenant
  const period = await db.query.commissionPeriods.findFirst({
    where: and(eq(commissionPeriods.id, periodId), eq(commissionPeriods.tenantId, ctx.tenantId)),
  });
  if (!period) return;

  await db
    .update(commissions)
    .set({ periodId })
    .where(
      and(
        eq(commissions.tenantId, ctx.tenantId),
        isNull(commissions.periodId),
        eq(commissions.status, "pending"),
        gte(commissions.createdAt, period.startDate),
        lte(commissions.createdAt, period.endDate),
      ),
    );

  revalidatePath("/pos/comisiones");
}
