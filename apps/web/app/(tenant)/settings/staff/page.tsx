import { db, staff, services, staffServices, locations, staffGoogleSettings } from "@vitalsync/db";
import { and, eq, isNull } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { createStaff } from "./actions";
import { StaffTable } from "./staff-table";
import { StaffForm } from "./staff-form";

export default async function StaffPage() {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;

  const [locale, items, serviceList, links, locationList, googleRows] = await Promise.all([
    getLocale(),
    db.query.staff.findMany({
      where: and(eq(staff.tenantId, ctx.tenantId), isNull(staff.deletedAt)),
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db.query.services.findMany({
      where: and(eq(services.tenantId, ctx.tenantId), isNull(services.deletedAt)),
      columns: { id: true, name: true },
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db
      .select({ staffId: staffServices.staffId, serviceId: staffServices.serviceId })
      .from(staffServices)
      .innerJoin(staff, eq(staffServices.staffId, staff.id))
      .where(and(eq(staff.tenantId, ctx.tenantId), isNull(staff.deletedAt))),
    db.query.locations.findMany({
      where: and(eq(locations.tenantId, ctx.tenantId), eq(locations.isActive, true)),
      columns: { id: true, name: true },
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db.query.staffGoogleSettings.findMany({
      where: eq(staffGoogleSettings.tenantId, ctx.tenantId),
      columns: {
        staffId: true,
        googleEmail: true,
        accessToken: true,
        refreshToken: true,
        syncEnabled: true,
      },
    }),
  ]);
  const t = getT(locale);

  const linksByStaff = new Map<string, string[]>();
  for (const l of links) {
    const list = linksByStaff.get(l.staffId) ?? [];
    list.push(l.serviceId);
    linksByStaff.set(l.staffId, list);
  }
  const svcName = new Map(serviceList.map((s) => [s.id, s.name]));

  const googleByStaff = new Map(
    googleRows.map((g) => [
      g.staffId,
      {
        connected: !!g.accessToken && !!g.refreshToken && !!g.googleEmail,
        email: g.googleEmail,
        syncEnabled: g.syncEnabled,
      },
    ]),
  );

  const rows = items.map((item) => {
    const svcIds = linksByStaff.get(item.id) ?? [];
    return {
      id: item.id,
      name: item.name,
      email: item.email ?? "-",
      phone: item.phone ?? "-",
      activeLabel: item.isActive ? t("common.yes") : t("common.no"),
      google: googleByStaff.get(item.id) ?? {
        connected: false,
        email: null,
        syncEnabled: false,
      },
      servicesLabel:
        svcIds.length === 0
          ? t("staff.no-services")
          : svcIds.map((id) => svcName.get(id) ?? "").filter(Boolean).join(", "),
      _raw: {
        id: item.id,
        name: item.name,
        email: item.email ?? null,
        phone: item.phone ?? null,
        locationId: item.locationId ?? null,
        isActive: item.isActive,
        serviceIds: svcIds,
      },
    };
  });

  const serviceOptions = serviceList.map((s) => ({ label: s.name, value: s.id }));
  const locationOptions = locationList.map((l) => ({ label: l.name, value: l.id }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("staff.title")} subtitle={t("staff.subtitle")} />

        <div className="mt-6 space-y-6">
          <SectionCard title={t("staff.add")}>
            <StaffForm
              action={createStaff}
              services={serviceOptions}
              locations={locationOptions}
              labels={{
                name: t("common.name"),
                email: t("common.email"),
                phone: t("common.phone"),
                location: t("staff.location"),
                locationPlaceholder: t("staff.location-placeholder"),
                services: t("staff.services"),
                servicesPlaceholder: t("staff.services-placeholder"),
                servicesEmpty: t("staff.services-empty"),
                submit: t("common.add"),
              }}
            />
          </SectionCard>

          <SectionCard
            title={t("staff.registered")}
            description={`${rows.length} ${t("nav.staff").toLowerCase()}`}
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto">
              <StaffTable
                rows={rows}
                services={serviceOptions}
                locations={locationOptions}
                labels={{
                  name: t("common.name"),
                  email: t("common.email"),
                  phone: t("common.phone"),
                  active: t("common.active"),
                  services: t("staff.services"),
                  actions: t("common.actions"),
                  schedule: t("common.schedule"),
                  edit: t("common.edit"),
                  delete: t("common.delete"),
                  google: t("staff.google"),
                  googleConnect: t("staff.google-connect"),
                  googleDisconnect: t("staff.google-disconnect"),
                  googleReconnect: t("staff.google-reconnect"),
                  editTitle: t("staff.edit-title"),
                  fieldName: t("common.name"),
                  fieldEmail: t("common.email"),
                  fieldPhone: t("common.phone"),
                  fieldLocation: t("staff.location"),
                  fieldLocationPlaceholder: t("staff.location-placeholder"),
                  fieldServices: t("staff.services"),
                  fieldServicesPlaceholder: t("staff.services-placeholder"),
                  fieldActive: t("common.active"),
                  save: t("common.save"),
                  cancel: t("common.cancel"),
                }}
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
