"use server";

import { z } from "zod";
import { db, tenants, memberships, users, tenantSubscriptions } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { getSuperAdmin } from "@/lib/super-admin";
import { uploadFile } from "@/lib/storage";

const schema = z.object({
  firstName: z.string().min(2),
  lastName: z.string().min(2),
  businessName: z.string().min(2),
  slug: z.string().min(3).max(63).regex(/^[a-z0-9-]+$/),
  ownerEmail: z.string().email(),
  password: z.string().min(8),
});

export async function createTenantWithOwner(formData: FormData) {
  const admin = await getSuperAdmin();
  if (!admin) return { error: "Forbidden" };

  const parsed = schema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    businessName: formData.get("businessName"),
    slug: formData.get("slug"),
    ownerEmail: formData.get("ownerEmail"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.flatten().fieldErrors };

  const { firstName, lastName, businessName, slug, ownerEmail, password } = parsed.data;
  const ownerName = `${firstName} ${lastName}`;

  const dup = await db.query.tenants.findFirst({
    where: eq(tenants.slug, slug),
    columns: { id: true },
  });
  if (dup) return { error: "Ese subdominio ya existe." };

  const existingUser = await db.query.users.findFirst({
    where: eq(users.email, ownerEmail),
    columns: { id: true },
  });
  if (existingUser) {
    return {
      error: "Ese email ya tiene cuenta. Asígnale el tenant manualmente por ahora.",
    };
  }

  // Logo upload
  let logoUrl: string | undefined;
  const logoFile = formData.get("logo") as File | null;
  if (logoFile && logoFile.size > 0) {
    const bytes = await logoFile.arrayBuffer();
    const buffer = Buffer.from(bytes);
    const ext = logoFile.name.split(".").pop() ?? "png";
    const key = `logos/${slug}-${Date.now()}.${ext}`;
    try {
      logoUrl = await uploadFile(key, buffer, logoFile.type);
    } catch {
      // non-fatal: tenant is created without logo
    }
  }

  const userResult = await auth.api.signUpEmail({
    body: { email: ownerEmail, password, name: ownerName },
  });
  if (!userResult?.user) return { error: "No se pudo crear la cuenta." };

  // Mark as mustChangePassword
  await db
    .update(users)
    .set({ mustChangePassword: true })
    .where(eq(users.id, userResult.user.id as string));

  const [tenant] = await db
    .insert(tenants)
    .values({ slug, name: businessName, status: "trial", logoUrl })
    .returning({ id: tenants.id, slug: tenants.slug });
  if (!tenant) return { error: "No se pudo crear el tenant." };

  await db.insert(memberships).values({
    tenantId: tenant.id,
    userId: userResult.user.id as string,
    role: "owner" as const,
  });

  // Suscripción trial inicial (igual que el registro público). Sin esto, el
  // gate de suscripción bloquearía el acceso al tenant recién creado.
  const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const today = new Date().toISOString().split("T")[0]!;
  const trialEnd = trialEndsAt.toISOString().split("T")[0]!;
  await db.insert(tenantSubscriptions).values({
    tenantId: tenant.id,
    plan: "starter",
    status: "trialing",
    trialEndsAt,
    currentPeriodStart: today,
    currentPeriodEnd: trialEnd,
  });

  return {
    success: true,
    slug: tenant.slug,
    ownerEmail,
    ownerName,
    password,
    logoUrl,
    dashboardUrl: `https://${tenant.slug}.vitalsyncapp.cloud/dashboard`,
  };
}

export async function generateSlug(businessName: string): Promise<string> {
  return businessName
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}
