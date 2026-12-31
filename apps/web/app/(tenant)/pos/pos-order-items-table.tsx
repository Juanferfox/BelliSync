"use client";

import { useEffect, useState, useTransition } from "react";
import { Button, Column, DataTable, InputNumber } from "@/lib/primereact";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";
import { removeOrderItem, updateOrderItemQty } from "./actions";

type Row = {
  id: string;
  itemIdLabel: string;
  itemType: string;
  qty: number;
  unitPriceLabel: string;
  totalLabel: string;
};

export function PosOrderItemsTable({
  rows,
  headers,
  removeLabel,
}: {
  rows: Row[];
  headers: string[];
  removeLabel: string;
}) {
  const [globalFilter, setGlobalFilter] = useState("");
  const EXCEL_COLS: ExcelColumn[] = [
    { key: "itemIdLabel", header: headers[0] ?? "Ítem" },
    { key: "itemType", header: headers[1] ?? "Tipo" },
    { key: "qty", header: headers[2] ?? "Cantidad" },
    { key: "unitPriceLabel", header: headers[3] ?? "Precio unitario" },
    { key: "totalLabel", header: headers[4] ?? "Total" },
  ];

  return (
    <>
      <TableToolbar
        exportData={rows}
        columns={EXCEL_COLS}
        exportFileName="orden"
        globalFilter={globalFilter}
        onGlobalFilterChange={setGlobalFilter}
      />
      <DataTable
        value={rows}
        dataKey="id"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="No hay registros para mostrar"
        className="vs-table"
        tableStyle={{ minWidth: "50rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["itemIdLabel", "itemType", "unitPriceLabel", "totalLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
      >
        <Column field="itemIdLabel" sortable header={headers[0]} />
        <Column
          header={headers[1]}
          body={(r: Row) =>
            r.itemType === "product"
              ? "Producto"
              : r.itemType === "service"
                ? "Servicio"
                : "Personalizada"
          }
        />
        <Column
          header={headers[2]}
          body={(r: Row) =>
            r.itemType === "product" ? (
              <QtyEditor id={r.id} qty={r.qty} />
            ) : (
              <span>{r.qty}</span>
            )
          }
          style={{ width: "10rem" }}
        />
        <Column field="unitPriceLabel" sortable header={headers[3]} />
        <Column
          field="totalLabel" sortable
          header={headers[4]}
          className="font-bold"
          bodyClassName="font-bold text-900"
        />
        <Column
          header=""
          body={(r: Row) => <RemoveItemButton id={r.id} label={removeLabel} />}
          style={{ width: "8rem" }}
        />
      </DataTable>
    </>
  );
}

function QtyEditor({ id, qty }: { id: string; qty: number }) {
  const [value, setValue] = useState(qty);
  const [pending, startTransition] = useTransition();

  useEffect(() => setValue(qty), [qty]);

  const commit = (newVal: number) => {
    if (pending || newVal === qty || !Number.isInteger(newVal) || newVal < 1) return;
    startTransition(async () => {
      const res = await updateOrderItemQty(id, newVal);
      if (res && "error" in res) {
        // eslint-disable-next-line no-alert
        alert(res.error);
        setValue(qty); // revert on error
      }
    });
  };

  return (
    <InputNumber
      value={value}
      onValueChange={(e) => {
        const next = e.value ?? 1;
        setValue(next);
        commit(next);
      }}
      min={1}
      showButtons
      buttonLayout="horizontal"
      decrementButtonClassName="p-button-outlined p-button-sm"
      incrementButtonClassName="p-button-outlined p-button-sm"
      incrementButtonIcon="pi pi-plus"
      decrementButtonIcon="pi pi-minus"
      inputClassName="w-12 text-center text-sm font-bold"
      disabled={pending}
      className="w-full"
    />
  );
}

function RemoveItemButton({ id, label }: { id: string; label: string }) {
  const [pending, startTransition] = useTransition();

  const handleRemove = () => {
    startTransition(async () => {
      const res = await removeOrderItem(id);
      if (res && "error" in res) {
        // eslint-disable-next-line no-alert
        alert(res.error);
      }
    });
  };

  return (
    <Button
      outlined
      severity="danger"
      size="small"
      icon="pi pi-trash"
      label={label}
      loading={pending}
      disabled={pending}
      onClick={handleRemove}
    />
  );
}
