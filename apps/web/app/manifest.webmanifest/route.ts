import { NextResponse } from "next/server";
import { db, tenants, tenantBranding } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";

export async function GET(): Promise<NextResponse> {
  const h = await headers();
  const slug = h.get("x-tenant-slug");

  const DEFAULT_ICONS = [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ];

  if (!slug) {
    return NextResponse.json({
      id: "/",
      scope: "/",
      name: "BelliSync",
      short_name: "BelliSync",
      start_url: "/",
      display: "standalone",
      background_color: "#ffffff",
      theme_color: "#2563eb",
      icons: DEFAULT_ICONS,
    });
  }

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.slug, slug),
    columns: { id: true },
  });

  if (!tenant) {
    return NextResponse.json({ name: "BelliSync" }, { status: 404 });
  }

  const branding = await db.query.tenantBranding.findFirst({
    where: eq(tenantBranding.tenantId, tenant.id),
  });

  const name = branding?.appName ?? slug;
  // Si el tenant subió logo, lo usamos como icono principal; siempre incluimos
  // los iconos por defecto de VitalSync como respaldo (192/512 + maskable).
  const icons = branding?.logoUrl
    ? [
        { src: branding.logoUrl, sizes: "512x512", type: "image/png", purpose: "any" },
        ...DEFAULT_ICONS,
      ]
    : DEFAULT_ICONS;

  const themeColor = branding?.primaryHsl
    ? `hsl(${branding.primaryHsl})`
    : "#2563eb";

  return NextResponse.json({
    id: "/",
    scope: "/",
    name,
    short_name: name.slice(0, 12),
    // El PWA del tenant abre directo en el panel (si no hay sesión, irá a login).
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: themeColor,
    icons,
  });
}
