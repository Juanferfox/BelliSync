"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Column, DataTable } from "@/lib/primereact";
import { ProductRowActions } from "./product-row-actions";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { ImportWizard } from "@/components/prime/import-wizard";
import { usePlanFeature } from "@/components/plan-features-provider";
import type { ImportConfig } from "@/lib/import/types";
import { importProducts } from "./actions";

const PRODUCTS_IMPORT: ImportConfig = {
  entityLabel: "productos",
  templateName: "productos",
  fields: [
    { key: "name", label: "Nombre", required: true, example: "Shampoo 500ml" },
    { key: "sku", label: "SKU", example: "SH-500" },
    { key: "priceCents", label: "Precio", required: true, example: "25000", hint: "Precio de venta en pesos" },
    { key: "costCents", label: "Costo", example: "12000", hint: "Costo en pesos" },
    { key: "stockQty", label: "Stock", example: "10" },
    { key: "lowStockThreshold", label: "Stock mínimo", example: "5" },
    { key: "description", label: "Descripción", example: "Cabello graso" },
  ],
  onImport: importProducts,
};

type Row = {
  id: string;
  name: string;
  sku: string;
  description: string | null;
  priceLabel: string;
  stockQty: number;
  lowStockThreshold: number;
  priceCents: number;
  costCents: number;
  active: boolean;
  lastMovementLabel: string;
};

const EXCEL_COLS: ExcelColumn[] = [
  { key: "name", header: "Nombre" },
  { key: "sku", header: "SKU" },
  { key: "priceLabel", header: "Precio" },
  { key: "stockQty", header: "Stock" },
  { key: "lowStockThreshold", header: "Stock mínimo" },
  { key: "lastMovementLabel", header: "Último movimiento" },
];

export function ProductsTable({
  rows,
  labels,
}: {
  rows: Row[];
  labels: {
    name: string;
    sku: string;
    price: string;
    stock: string;
    actions: string;
    delete: string;
    edit: string;
    save: string;
    cancel: string;
    confirmTitle: string;
    confirmBody: string;
    confirmYes: string;
    confirmNo: string;
    fieldName: string;
    fieldSku: string;
    fieldPrice: string;
    fieldCost: string;
    fieldLowStock: string;
  };
}) {
  const [globalFilter, setGlobalFilter] = useState("");
  const [showImport, setShowImport] = useState(false);
  const canImport = usePlanFeature("excel_import");
  const router = useRouter();

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="productos" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter}>
        {canImport && (
          <Button icon="pi pi-upload" label="Importar Excel" outlined size="small" onClick={() => setShowImport(true)} />
        )}
      </TableToolbar>

      {canImport && (
        <ImportWizard
          config={PRODUCTS_IMPORT}
          open={showImport}
          onClose={() => setShowImport(false)}
          onDone={() => router.refresh()}
        />
      )}
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="No hay registros para mostrar"
        className="vs-table"
        tableStyle={{ minWidth: "62rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["name", "sku", "priceLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column
          field="name" sortable
          header={labels.name}
          body={(r: Row) => (
            <div className="flex flex-col">
              <span className="font-semibold text-900">{r.name}</span>
            </div>
          )}
        />

        <Column
          header={labels.sku}
          body={(r: Row) => (
            <span className="inline-flex rounded-full bg-muted px-2 py-1 font-mono text-xs font-medium text-color-secondary">
              {r.sku}
            </span>
          )}
        />

        <Column
          field="priceLabel" sortable
          header={labels.price}
          body={(r: Row) => (
            <span className="font-semibold text-900">{r.priceLabel}</span>
          )}
        />

        <Column
          header={labels.stock}
          body={(r: Row) => (
            <span
              className={
                r.stockQty <= r.lowStockThreshold
                  ? "inline-flex rounded-full bg-red-100 px-2 py-1 text-xs font-bold text-red-600"
                  : "inline-flex rounded-full bg-green-100 px-2 py-1 text-xs font-bold text-green-700"
              }
            >
              {r.stockQty}
            </span>
          )}
        />

        <Column
          field="lowStockThreshold"
          sortable
          header="Mínimo"
          body={(r: Row) => <span className="font-medium text-color-secondary">{r.lowStockThreshold}</span>}
        />

        <Column
          field="lastMovementLabel"
          sortable
          header="Último movimiento"
          body={(r: Row) => <span className="text-sm text-color-secondary">{r.lastMovementLabel}</span>}
        />

        <Column
          header={labels.actions}
          body={(r: Row) => (
            <ProductRowActions
              product={{
                id: r.id,
                name: r.name,
                sku: r.sku === "-" ? null : r.sku,
                description: r.description,
                priceCents: r.priceCents,
                costCents: r.costCents,
                stockQty: r.stockQty,
                lowStockThreshold: r.lowStockThreshold,
                active: r.active,
              }}
              labels={{
                delete: labels.delete,
                edit: labels.edit,
                save: labels.save,
                cancel: labels.cancel,
                confirmTitle: labels.confirmTitle,
                confirmBody: labels.confirmBody,
                confirmYes: labels.confirmYes,
                confirmNo: labels.confirmNo,
                fieldName: labels.fieldName,
                fieldSku: labels.fieldSku,
                fieldPrice: labels.fieldPrice,
                fieldCost: labels.fieldCost,
                fieldLowStock: labels.fieldLowStock,
              }}
            />
          )}
          style={{ width: "19rem" }}
        />
      </DataTable>
    </>
  );
}
