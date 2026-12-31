import { db, auditLog } from "@vitalsync/db";
import { desc, eq } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { PageMain, PageHeader, PageContainer, SectionCard } from "@/components/prime/form-layout";
import { AuditTable } from "./audit-table";

export default async function AuditPage() {
  const ctx = await requireFeature("audit_trail");
  if (!ctx) return null;
  const t = getT(await getLocale());

  const logs = await db
    .select()
    .from(auditLog)
    .where(eq(auditLog.tenantId, ctx.tenantId))
    .orderBy(desc(auditLog.createdAt))
    .limit(100);

  const rows = logs.map((log) => ({
    id: log.id,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    userId: log.userId,
    createdAtLabel: log.createdAt?.toLocaleString() ?? "-",
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("audit.title")} subtitle={t("audit.subtitle")} />

        <div className="mt-6">
          <SectionCard
            description={`${rows.length} ${t("audit.title").toLowerCase()}`}
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto">
              <AuditTable
                rows={rows}
                labels={{
                  action: t("audit.action"),
                  entity: t("audit.entity"),
                  entityId: t("audit.entity"),
                  user: t("audit.user"),
                  date: t("audit.at"),
                  empty: t("common.empty-table"),
                }}
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
