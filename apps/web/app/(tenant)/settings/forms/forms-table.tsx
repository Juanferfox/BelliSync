"use client";

import { useState } from "react";
import { Button, Column, DataTable, Dialog } from "@/lib/primereact";
import Link from "next/link";
import { duplicateTemplate, toggleTemplate } from "./actions";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { FormTemplatePreview, type PreviewLabels } from "./form-template-preview";
import type { AnyFormSchema } from "@/lib/form-schema";

type Row = {
  id: string;
  name: string;
  appliesTo: string;
  activeLabel: string;
  active: boolean;
  description: string | null;
  schema: AnyFormSchema;
};

export function FormsTable({
  rows,
  labels,
}: {
  rows: Row[];
  labels: {
    name: string;
    appliesTo: string;
    active: string;
    activate: string;
    deactivate: string;
    empty: string;
    actions: string;
    edit: string;
    duplicate: string;
    close: string;
    preview: PreviewLabels;
  };
}) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [preview, setPreview] = useState<Row | null>(null);

  const EXCEL_COLS: ExcelColumn[] = [
    { key: "name", header: labels.name },
    { key: "appliesTo", header: labels.appliesTo },
    { key: "activeLabel", header: labels.active },
  ];

  return (
    <>
      <TableToolbar exportData={rows.map(({ name, appliesTo, activeLabel }) => ({ name, appliesTo, activeLabel }))} columns={EXCEL_COLS} exportFileName="formularios" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage={labels.empty}
        tableStyle={{ minWidth: "50rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["name", "appliesTo", "activeLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="name" sortable header={labels.name} />
        <Column
          header={labels.appliesTo}
          body={(r: Row) => <span className="capitalize">{({ client: "Cliente", booking: "Atención", intake: "Ingreso" } as Record<string, string>)[r.appliesTo] ?? r.appliesTo}</span>}
        />
        <Column field="activeLabel" sortable header={labels.active} />
        <Column
          header={labels.actions}
          body={(r: Row) => (
            <div className="flex flex-wrap gap-2 align-items-center">
              <Button outlined size="small" type="button" icon="pi pi-eye" label={labels.preview.title} aria-label={`${labels.preview.title}: ${r.name}`} onClick={() => setPreview(r)} />
              <Link href={`/settings/forms?template=${r.id}`} className="p-button p-button-sm p-button-outlined">{labels.edit}</Link>
              <form action={duplicateTemplate.bind(null, r.id)}><Button outlined size="small" type="submit" label={labels.duplicate} /></form>
              <form action={toggleTemplate.bind(null, r.id)}>
                <Button outlined size="small" type="submit">{r.active ? labels.deactivate : labels.activate}</Button>
              </form>
            </div>
          )}
          style={{ width: "34rem" }}
        />
      </DataTable>
      <Dialog
        visible={preview !== null}
        onHide={() => setPreview(null)}
        header={preview ? `${labels.preview.title}: ${preview.name}` : labels.preview.title}
        modal
        draggable={false}
        style={{ width: "64rem", maxWidth: "95vw" }}
        breakpoints={{ "640px": "95vw" }}
        footer={<Button type="button" outlined label={labels.close} onClick={() => setPreview(null)} />}
      >
        {preview && <FormTemplatePreview key={preview.id} template={preview} labels={labels.preview} />}
      </Dialog>
    </>
  );
}
