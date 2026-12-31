"use server";

import { z } from "zod";
import { db, tenants, memberships, users, tenantSubscriptions, sessions, accounts } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { Resend } from "resend";

const emailFrom = process.env.EMAIL_FROM ?? "BelliSync <noreply@neuratik.com.co>";
const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";

const schema = z.object({
  name: z.string().min(2, "Nombre muy corto"),
  email: z.string().email("Email inválido"),
  password: z.string().min(8, "Mínimo 8 caracteres"),
  businessName: z.string().min(2, "Nombre del negocio muy corto"),
});

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

const RESERVED_SLUGS = new Set(["www", "api", "app", "admin", "mail", "book", "static", "assets", "vitalsync"]);

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function registerTenant(
  formData: FormData,
): Promise<{ slug: string } | { error: string }> {
  const parsed = schema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    businessName: formData.get("businessName"),
  });
  if (!parsed.success) {
    const first = Object.values(parsed.error.flatten().fieldErrors).flat()[0];
    return { error: first ?? "Datos inválidos." };
  }

  const { name, email, password, businessName } = parsed.data;

  const existingUser = await db.query.users.findFirst({
    where: eq(users.email, email),
    columns: { id: true },
  });
  if (existingUser) return { error: "Ese email ya tiene una cuenta." };

  // Slug único: deja espacio para el sufijo (límite 63) y evita vacíos/reservados.
  let base = generateSlug(businessName).slice(0, 50).replace(/-+$/g, "");
  if (base.length < 2) base = "negocio";
  if (RESERVED_SLUGS.has(base)) base = `${base}-negocio`;
  let slug = base;
  for (let attempt = 0; attempt < 5; attempt++) {
    const taken = await db.query.tenants.findFirst({
      where: eq(tenants.slug, slug),
      columns: { id: true },
    });
    if (!taken) break;
    slug = `${base}-${Math.random().toString(36).slice(2, 7)}`;
  }

  const userResult = await auth.api.signUpEmail({
    body: { email, password, name },
  });
  if (!userResult?.user) return { error: "No se pudo crear la cuenta." };

  const userId = userResult.user.id as string;

  const trialEndsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const today = new Date().toISOString().split("T")[0]!;
  const trialEnd = trialEndsAt.toISOString().split("T")[0]!;

  let tenant: { id: string; slug: string } | undefined;
  try {
    tenant = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(tenants)
        .values({ slug, name: businessName, status: "trial" })
        .returning({ id: tenants.id, slug: tenants.slug });
      if (!created) throw new Error("tenant insert failed");
      await tx.insert(tenantSubscriptions).values({
        tenantId: created.id,
        plan: "starter",
        status: "trialing",
        trialEndsAt,
        currentPeriodStart: today,
        currentPeriodEnd: trialEnd,
      });
      await tx.insert(memberships).values({ tenantId: created.id, userId, role: "owner" });
      return created;
    });
  } catch (err) {
    console.error("[register] no se pudo crear el negocio", err);
    // Compensación: sin negocio, el correo no debe quedar ocupado.
    await db.delete(sessions).where(eq(sessions.userId, userId)).catch(() => {});
    await db.delete(accounts).where(eq(accounts.userId, userId)).catch(() => {});
    await db.delete(users).where(eq(users.id, userId)).catch(() => {});
    return { error: "No pudimos crear tu negocio. Intenta de nuevo en un momento." };
  }

  // Welcome email (non-blocking)
  const resend = new Resend(process.env.RESEND_API_KEY ?? "re_test");
  const dashboardUrl =
    process.env.NODE_ENV === "production"
      ? `https://${slug}.vitalsyncapp.cloud/dashboard`
      : `${appUrl}/dashboard`;

  resend.emails
    .send({
      from: emailFrom,
      to: email,
      subject: "¡Bienvenido a BelliSync! Tu prueba de 7 días empieza ahora",
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:0 auto;padding:32px 24px;color:#111">
          <h2 style="margin:0 0 8px;font-size:24px;font-weight:800">Hola ${escapeHtml(name)} 👋</h2>
          <p style="margin:0 0 16px;color:#555;font-size:15px;line-height:1.6">
            Tu cuenta de <strong>${escapeHtml(businessName)}</strong> en BelliSync ya está lista.
            Tienes <strong>7 días gratis</strong> para explorar todo.
          </p>
          <a href="${dashboardUrl}"
             style="display:inline-block;background:#006DFF;color:#fff;text-decoration:none;
                    padding:12px 28px;border-radius:12px;font-weight:700;font-size:15px">
            Ir a mi panel
          </a>
          <p style="margin:24px 0 0;color:#999;font-size:13px">
            Tu prueba vence el ${trialEndsAt.toLocaleDateString("es-CO")}. Después podrás elegir un plan.
          </p>
        </div>
      `,
    })
    .catch((err) => console.error("[register] welcome email failed", err));

  return { slug: tenant.slug };
}
