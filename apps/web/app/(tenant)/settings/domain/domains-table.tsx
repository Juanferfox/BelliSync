"use client";

import { useState } from "react";
import { Button, Column, DataTable } from "@/lib/primereact";
import { deleteDomain, verifyDomain } from "./actions";
import { ConfirmDeleteButton } from "@/components/prime/confirm-delete-button";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";

type Row = {
  id: string;
  host: string;
  verifiedAt: Date | null;
};

const EXCEL_COLS: ExcelColumn[] = [
  { key: "host", header: "Dominio" },
  { key: "status", header: "Estado" },
];

export function DomainsTable({
  rows,
  labels,
}: {
  rows: Row[];
  labels: {
    domain: string;
    status: string;
    actions: string;
    verified: string;
    pending: string;
    verify: string;
    delete: string;
  };
}) {
  const [globalFilter, setGlobalFilter] = useState("");

  const exportRows = rows.map((r) => ({
    ...r,
    status: r.verifiedAt ? labels.verified : labels.pending,
  }));

  return (
    <>
      <TableToolbar exportData={exportRows} columns={EXCEL_COLS} exportFileName="dominios" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage="No hay registros para mostrar"
        tableStyle={{ minWidth: "50rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["host"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column
          field="host"
          sortable
          header={labels.domain}
          body={(r: Row) => <span className="font-mono text-xs">{r.host}</span>}
        />
        <Column
          header={labels.status}
          sortable
          sortField="verifiedAt"
          body={(r: Row) =>
            r.verifiedAt ? (
              <span className="text-green-600 text-xs font-medium">{labels.verified}</span>
            ) : (
              <span className="text-yellow-600 text-xs font-medium">{labels.pending}</span>
            )
          }
          style={{ width: "10rem" }}
        />
        <Column
          header={labels.actions}
          body={(r: Row) => (
            <div className="flex gap-1">
              {!r.verifiedAt && (
                <Button
                  outlined
                  size="small"
                  type="button"
                  onClick={async () => {
                    const result = await verifyDomain(r.id);
                    if (result && "error" in result) {
                      alert(result.error);
                    }
                  }}
                >
                  {labels.verify}
                </Button>
              )}
              <ConfirmDeleteButton
                onConfirm={() => deleteDomain(r.id)}
                label={labels.delete}
              />
            </div>
          )}
          style={{ width: "18rem" }}
        />
      </DataTable>
    </>
  );
}
