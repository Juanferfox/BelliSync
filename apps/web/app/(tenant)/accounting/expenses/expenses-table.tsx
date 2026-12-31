"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Column, DataTable } from "@/lib/primereact";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { ConfirmDeleteDoubleButton } from "@/components/prime/confirm-delete-double-button";
import { ImportWizard } from "@/components/prime/import-wizard";
import { usePlanFeature } from "@/components/plan-features-provider";
import type { ImportConfig } from "@/lib/import/types";
import { deleteExpense, importExpenses } from "./actions";
import { EditExpenseDialog, type ExpenseEditRow } from "./edit-expense-dialog";

const EXPENSES_IMPORT: ImportConfig = {
  entityLabel: "gastos",
  templateName: "gastos",
  fields: [
    { key: "date", label: "Fecha", required: true, example: "2026-01-15", hint: "Formato AAAA-MM-DD" },
    { key: "category", label: "Categoría", required: true, example: "Arriendo", hint: "Debe existir en Contabilidad" },
    { key: "amountCents", label: "Monto", required: true, example: "500000", hint: "En pesos" },
    { key: "taxCents", label: "IVA", example: "0", hint: "En pesos" },
    { key: "paymentMethod", label: "Método", example: "cash", hint: "cash, transfer, card u other" },
    { key: "supplier", label: "Proveedor", example: "Inmobiliaria XYZ", hint: "Opcional, por nombre" },
    { key: "description", label: "Descripción", example: "Local centro" },
  ],
  onImport: importExpenses,
};

type Row = ExpenseEditRow & {
  dateLabel: string;
  categoryName: string;
  totalLabel: string;
};

export function ExpensesTable({
  rows,
  categories,
  suppliers,
  labels,
}: {
  rows: Row[];
  categories: { label: string; value: string }[];
  suppliers: { label: string; value: string }[];
  labels: {
    date: string;
    category: string;
    total: string;
    method: string;
    description: string;
    empty: string;
  };
}) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [editing, setEditing] = useState<ExpenseEditRow | null>(null);
  const [showImport, setShowImport] = useState(false);
  const canImport = usePlanFeature("excel_import");
  const router = useRouter();

  const EXCEL_COLS: ExcelColumn[] = [
    { key: "dateLabel", header: labels.date },
    { key: "categoryName", header: labels.category },
    { key: "totalLabel", header: labels.total },
    { key: "paymentMethod", header: labels.method },
    { key: "description", header: labels.description },
  ];

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="gastos" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter}>
        {canImport && (
          <Button icon="pi pi-upload" label="Importar Excel" outlined size="small" onClick={() => setShowImport(true)} />
        )}
      </TableToolbar>

      {canImport && (
        <ImportWizard
          config={EXPENSES_IMPORT}
          open={showImport}
          onClose={() => setShowImport(false)}
          onDone={() => router.refresh()}
        />
      )}
      <DataTable
        value={rows}
        dataKey="id"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage={labels.empty}
        tableStyle={{ minWidth: "60rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["dateLabel", "categoryName", "totalLabel", "paymentMethod", "description"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="dateLabel" sortable header={labels.date} className="text-xs" />
        <Column field="categoryName" sortable header={labels.category} />
        <Column field="totalLabel" sortable header={labels.total} />
        <Column
          header={labels.method}
          body={(r: Row) => <span className="capitalize">{r.paymentMethod}</span>}
        />
        <Column
          header={labels.description}
          className="text-xs"
          body={(r: Row) => r.description ?? "-"}
        />
        <Column
          header="Acciones"
          style={{ width: "9rem" }}
          body={(r: Row) => (
            <div className="flex gap-1">
              <Button
                outlined
                size="small"
                icon="pi pi-pencil"
                aria-label="Editar"
                onClick={() =>
                  setEditing({
                    id: r.id,
                    categoryId: r.categoryId,
                    supplierId: r.supplierId,
                    amountCents: r.amountCents,
                    taxCents: r.taxCents,
                    paymentMethod: r.paymentMethod,
                    date: r.date,
                    description: r.description,
                  })
                }
              />
              <ConfirmDeleteDoubleButton
                iconOnly
                onConfirm={() => deleteExpense(r.id)}
                header="Eliminar gasto"
                message="Vas a eliminar este gasto de forma permanente. Esto afecta los reportes de caja y contabilidad."
                confirmText="Sí, confirmo que deseo eliminar este gasto de forma permanente."
                confirmLabel="Eliminar gasto"
              />
            </div>
          )}
        />
      </DataTable>

      {editing && (
        <EditExpenseDialog
          row={editing}
          open={!!editing}
          onClose={() => setEditing(null)}
          categories={categories}
          suppliers={suppliers}
        />
      )}
    </>
  );
}
