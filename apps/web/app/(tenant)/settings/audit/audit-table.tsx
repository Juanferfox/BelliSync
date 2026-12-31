"use client";

import { useState } from "react";
import { Column, DataTable } from "@/lib/primereact";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";

type Row = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  userId: string | null;
  createdAtLabel: string;
};

export function AuditTable({
  rows,
  labels,
}: {
  rows: Row[];
  labels: { action: string; entity: string; entityId: string; user: string; date: string; empty: string };
}) {
  const [globalFilter, setGlobalFilter] = useState("");

  const EXCEL_COLS: ExcelColumn[] = [
    { key: "action", header: labels.action },
    { key: "entityType", header: labels.entity },
    { key: "entityId", header: labels.entityId },
    { key: "userId", header: labels.user },
    { key: "createdAtLabel", header: labels.date },
  ];

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="auditoria" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage={labels.empty}
        tableStyle={{ minWidth: "50rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["action", "entityType", "createdAtLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="action" sortable header={labels.action} />
        <Column field="entityType" sortable header={labels.entity} />
        <Column
          header={labels.entityId}
          body={(r: Row) => (
            <span className="font-mono text-xs">
              {r.entityId ? `${r.entityId.slice(0, 8)}...` : "-"}
            </span>
          )}
        />
        <Column
          header={labels.user}
          body={(r: Row) => (
            <span className="font-mono text-xs">
              {r.userId ? `${r.userId.slice(0, 8)}...` : "-"}
            </span>
          )}
        />
        <Column field="createdAtLabel" sortable header={labels.date} className="text-xs text-muted-foreground" />
      </DataTable>
    </>
  );
}
