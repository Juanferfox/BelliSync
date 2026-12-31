"use client";

import { useState } from "react";
import { Column, DataTable } from "@/lib/primereact";
import { TableToolbar, type ExcelColumn } from "@/components/prime/table-toolbar";

type OpenRow = {
  staffId: string;
  name: string;
  count: number;
  totalLabel: string;
};

type ClosedRow = {
  id: string;
  periodLabel: string;
  closedAtLabel: string;
};

export function OpenCommissionsTable({
  rows,
  labels,
}: {
  rows: OpenRow[];
  labels: { staff: string; count: string; total: string; empty: string };
}) {
  const [globalFilter, setGlobalFilter] = useState("");

  const EXCEL_COLS: ExcelColumn[] = [
    { key: "name", header: labels.staff },
    { key: "count", header: labels.count },
    { key: "totalLabel", header: labels.total },
  ];

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="comisiones-abiertas" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="staffId"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage={labels.empty}
        tableStyle={{ minWidth: "40rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["name", "totalLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="name" sortable header={labels.staff} />
        <Column field="count" sortable header={labels.count} />
        <Column field="totalLabel" sortable header={labels.total} className="font-medium" />
      </DataTable>
    </>
  );
}

export function ClosedPeriodsTable({
  rows,
  labels,
}: {
  rows: ClosedRow[];
  labels: { period: string; closedAt: string; empty: string };
}) {
  const [globalFilter, setGlobalFilter] = useState("");

  const EXCEL_COLS: ExcelColumn[] = [
    { key: "periodLabel", header: labels.period },
    { key: "closedAtLabel", header: labels.closedAt },
  ];

  return (
    <>
      <TableToolbar exportData={rows} columns={EXCEL_COLS} exportFileName="periodos-cerrados" globalFilter={globalFilter} onGlobalFilterChange={setGlobalFilter} />
      <DataTable
        value={rows}
        dataKey="id"
        className="vs-table"
        size="small"
        responsiveLayout="scroll"
        emptyMessage={labels.empty}
        tableStyle={{ minWidth: "40rem" }}
        globalFilter={globalFilter}
        globalFilterFields={["periodLabel", "closedAtLabel"]}
        paginator={rows.length > 10}
        rows={10}
        rowsPerPageOptions={[10, 25, 50]}
        paginatorTemplate="FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown"
      >
        <Column field="periodLabel" sortable header={labels.period} />
        <Column field="closedAtLabel" sortable header={labels.closedAt} className="text-xs text-muted-foreground" />
      </DataTable>
    </>
  );
}
