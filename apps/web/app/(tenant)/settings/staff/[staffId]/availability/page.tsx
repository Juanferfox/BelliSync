import { db, staff, availabilityRules } from "@vitalsync/db";
import { and, eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import Link from "next/link";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { AvailabilityEditor } from "./availability-editor";

export default async function AvailabilityPage({
  params,
}: {
  params: Promise<{ staffId: string }>;
}) {
  const { staffId } = await params;
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const t = getT(await getLocale());

  const [member, rules] = await Promise.all([
    db.query.staff.findFirst({
      where: and(eq(staff.id, staffId), eq(staff.tenantId, ctx.tenantId)),
      columns: { id: true, name: true },
    }),
    db.query.availabilityRules.findMany({
      where: and(
        eq(availabilityRules.tenantId, ctx.tenantId),
        eq(availabilityRules.staffId, staffId),
      ),
    }),
  ]);

  if (!member) return notFound();

  const initial: Record<number, { startTime: string; endTime: string } | null> = {
    0: null, 1: null, 2: null, 3: null, 4: null, 5: null, 6: null,
  };
  for (const r of rules) {
    if (r.dayOfWeek != null) {
      initial[r.dayOfWeek] = { startTime: r.startTime, endTime: r.endTime };
    }
  }

  return (
    <PageMain>
      <PageContainer className="max-w-4xl">
        <div className="mb-2">
          <Link href="/settings/staff" className="text-sm font-medium text-primary no-underline">
            ← {t("common.back")}
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PageHeader
            title={`${t("common.schedule")} — ${member.name}`}
            subtitle="Define los días y horas de atención de este miembro."
          />
        </div>

        <div className="mt-6">
          <SectionCard>
            <AvailabilityEditor
              staffId={staffId}
              initial={initial}
              labels={{
                enabled: t("common.active"),
                start: t("availability.start"),
                end: t("availability.end"),
                save: t("common.save"),
                cancel: t("common.cancel"),
                closed: t("availability.closed"),
              }}
            />
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
