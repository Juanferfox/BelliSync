"use server";

import { revalidatePath } from "next/cache";
import { createBookingSchema } from "@/lib/schemas/booking";
import { requireActiveMembership } from "@/lib/require-membership";
import { createBookingCore } from "./create-core";

export async function createBooking(formData: FormData) {
  const ctx = await requireActiveMembership();
  if (!ctx) return { error: "No tenant context" };

  const serviceIds = formData.getAll("serviceIds") as string[];

  const parsed = createBookingSchema.safeParse({
    clientId: formData.get("clientId") || undefined,
    packageSessionId: formData.get("packageSessionId") || undefined,
    staffId: formData.get("staffId"),
    locationId: formData.get("locationId"),
    startAt: formData.get("startAt"),
    serviceIds,
    notes: formData.get("notes") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.flatten().fieldErrors };
  }

  const result = await createBookingCore({
    tenantId: ctx.tenantId,
    ...parsed.data,
  });

  if ("success" in result) {
    revalidatePath("/calendar");
    if (parsed.data.clientId) revalidatePath(`/clients/${parsed.data.clientId}`);
  }
  return result;
}
