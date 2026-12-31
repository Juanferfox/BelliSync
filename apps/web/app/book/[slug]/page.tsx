import { db, tenants, locations } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { redirect, notFound } from "next/navigation";
import Link from "next/link";

/**
 * Landing pública de reservas: punto de entrada único `/book/<slug>`.
 * - 1 sede → redirige directo a la reserva de esa sede.
 * - varias → muestra selector de sede.
 * Así el negocio comparte un solo link sin preocuparse por la sede.
 */
export default async function BookLandingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.slug, slug),
    columns: { id: true, name: true },
  });
  if (!tenant) return notFound();

  const locs = await db.query.locations.findMany({
    where: and(eq(locations.tenantId, tenant.id), isNull(locations.deletedAt)),
    columns: { name: true, slug: true, address: true },
    orderBy: (l, { asc }) => [asc(l.name)],
  });

  if (locs.length === 0) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
        <h1 className="text-xl font-bold">{tenant.name}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Este negocio aún no tiene sedes disponibles para reservar.
        </p>
      </div>
    );
  }

  if (locs.length === 1) {
    redirect(`/book/${slug}/${locs[0]!.slug}`);
  }

  return (
    <div className="mx-auto min-h-screen max-w-lg px-6 py-12">
      <h1 className="text-2xl font-extrabold">{tenant.name}</h1>
      <p className="mt-1 text-sm text-muted-foreground">Elige una sede para reservar</p>

      <div className="mt-6 space-y-3">
        {locs.map((l) => (
          <Link
            key={l.slug}
            href={`/book/${slug}/${l.slug}`}
            className="block rounded-2xl border border-border/70 bg-card px-5 py-4 no-underline transition-all hover:border-primary/50 hover:shadow-sm"
          >
            <p className="m-0 font-bold text-foreground">{l.name}</p>
            {l.address && (
              <p className="m-0 mt-0.5 text-sm text-muted-foreground">{l.address}</p>
            )}
          </Link>
        ))}
      </div>
    </div>
  );
}
