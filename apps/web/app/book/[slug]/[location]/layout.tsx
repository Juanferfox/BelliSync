import { db, tenants } from "@vitalsync/db";
import { eq } from "drizzle-orm";

export default async function BookingLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const tenant = await db.query.tenants.findFirst({
    where: eq(tenants.slug, slug),
    columns: { id: true, name: true },
  });

  if (!tenant) {
    return (
      <main className="flex min-h-screen align-items-center justify-content-center surface-100 p-3">
        <div className="text-center">
          <h1 className="text-xl font-bold">No encontrado</h1>
          <p className="text-color-secondary">Este negocio no existe.</p>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen surface-100">
      <header className="flex align-items-center p-3 surface-card border-bottom-1 surface-border">
        <h1 className="text-lg font-semibold m-0">{tenant.name}</h1>
      </header>
      {children}
    </div>
  );
}
