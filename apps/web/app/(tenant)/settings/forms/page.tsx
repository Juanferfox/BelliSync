import { db, formTemplates } from "@vitalsync/db";
import { eq } from "drizzle-orm";
import { requireFeature } from "@/lib/require-feature";
import { getLocale } from "@/lib/locale";
import { getT } from "@/lib/i18n";
import { Button } from "@/lib/primereact";
import {
  PageMain,
  PageHeader,
  PageContainer,
  SectionCard,
} from "@/components/prime/form-layout";
import { copyBuiltinTemplate, installBuiltinTemplate } from "./actions";
import { FormsTable } from "./forms-table";
import { TemplateEditor } from "./template-editor";
import { requireMembership } from "@/lib/require-membership";
import { normalizeSchema, type AnyFormSchema } from "@/lib/form-schema";
import Link from "next/link";
import { BUILTIN_TEMPLATES } from "@/lib/clinical-templates";

export default async function FormsPage({ searchParams }: { searchParams: Promise<{ template?: string; saved?: string }> }) {
  const t = getT(await getLocale());
  const ctx = await requireFeature("forms");
  if (!ctx) return null;
  const member = await requireMembership();
  if (!member || !["owner", "admin"].includes(member.role)) return <p>Solo propietarios y administradores pueden configurar formularios.</p>;
  const query = await searchParams;

  const templates = await db.query.formTemplates.findMany({
    where: eq(formTemplates.tenantId, ctx.tenantId),
    orderBy: (tpl, { desc }) => [desc(tpl.createdAt)],
  });

  // Plantillas del catálogo que este tenant ya instaló.
  const installedKeys = new Set(
    templates.map((tpl) => tpl.builtinKey).filter((k): k is string => !!k),
  );

  const selected = templates.find((tpl) => tpl.id === query.template);

  const rows = templates.map((tpl) => ({
    id: tpl.id,
    name: tpl.name,
    appliesTo: tpl.appliesTo,
    activeLabel: tpl.active ? t("common.yes") : t("common.no"),
    active: tpl.active,
    description: tpl.description,
    schema: tpl.schema as AnyFormSchema,
  }));

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={t("forms.title")} subtitle={t("forms.subtitle")} />

        <div className="mt-6 space-y-6">
          <SectionCard
            title={t("forms.builtin-title")}
            description={t("forms.builtin-desc")}
          >
            <div className="grid! grid-cols-1! gap-3 md:grid-cols-2!">
              {BUILTIN_TEMPLATES.map((tpl) => {
                const installed = installedKeys.has(tpl.key);
                return (
                  <div
                    key={tpl.key}
                    className="flex flex-column justify-between gap-3 rounded-xl border border-border bg-card p-3"
                  >
                    <div>
                      <p className="m-0 font-bold">{tpl.name}</p>
                      <p className="m-0 mt-1 text-xs text-color-secondary">
                        {tpl.description}
                      </p>
                      <p className="m-0 mt-2 text-xs text-color-secondary">
                        {tpl.schema.sections.length} {t("forms.sections-count")}
                      </p>
                    </div>
                    <form action={(installed ? copyBuiltinTemplate : installBuiltinTemplate).bind(null, tpl.key)}>
                      <Button
                        type="submit"
                        outlined={installed}
                        size="small"
                        icon={installed ? "pi pi-copy" : "pi pi-download"}
                        className="w-full sm:w-auto"
                      >
                        <span className="ml-2">
                          {installed ? "Crear otra copia del catálogo" : t("forms.builtin-install")}
                        </span>
                      </Button>
                    </form>
                  </div>
                );
              })}
            </div>
          </SectionCard>

          <SectionCard title={selected ? `Editar: ${selected.name}` : "Crear plantilla desde cero"}>
            {query.saved === "1" && <p role="status">Plantilla guardada.</p>}
            {query.template && !selected && <p role="alert">No se encontró la plantilla en este establecimiento.</p>}
            {selected && <Link href="/settings/forms">Crear otra plantilla desde cero</Link>}
            <TemplateEditor key={selected?.id ?? "new"} template={selected ? {
              id: selected.id, name: selected.name, description: selected.description ?? "",
              appliesTo: selected.appliesTo, schema: normalizeSchema(selected.schema as AnyFormSchema),
            } : undefined} />
          </SectionCard>

          <SectionCard
            title={t("forms.registered")}
            description={`${rows.length} ${t("nav.forms").toLowerCase()}`}
            dividedHeader
            bodyClassName="p-0"
          >
            <div className="min-w-0 overflow-x-auto">
              <FormsTable
                rows={rows}
                labels={{
                  name: t("common.name"),
                  appliesTo: t("common.applies-to"),
                  active: t("common.active"),
                  activate: t("common.activate"),
                  deactivate: t("common.deactivate"),
                  empty: t("common.empty-table"),
                  actions: t("common.actions"),
                  edit: t("common.edit"),
                  duplicate: t("forms.duplicate"),
                  close: t("common.close"),
                  preview: {
                    title: t("forms.preview"),
                    notice: t("forms.preview-notice"),
                    signatures: t("forms.preview-signatures"),
                    signatureRoles: {
                      client: t("forms.signature"),
                      professional: t("forms.signature-professional"),
                      guardian: t("forms.signature-guardian"),
                      supervisor: t("forms.signature-supervisor"),
                    },
                  },
                }}
              />
            </div>
          </SectionCard>
        </div>
      </PageContainer>
    </PageMain>
  );
}
