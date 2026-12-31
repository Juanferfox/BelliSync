"use client";

import * as React from "react";
import { DataTable, Column } from "@/lib/primereact";

export type PrimeColumn<T> = Readonly<{
  header: React.ReactNode;
  field?: keyof T | string;
  body?: (row: T) => React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}>;

export function PrimeDataTable<T extends Record<string, unknown>>({
  value,
  columns,
  tableStyle,
  stripedRows = true,
  size = "small",
}: Readonly<{
  value: readonly T[];
  columns: readonly PrimeColumn<T>[];
  tableStyle?: React.CSSProperties;
  stripedRows?: boolean;
  size?: "small" | "normal" | "large";
}>) {
  return (
    <DataTable
      value={[...value]}
      stripedRows={stripedRows}
      size={size}
      tableStyle={tableStyle}
    >
      {columns.map((col, i) => (
        <Column
          // eslint-disable-next-line react/no-array-index-key
          key={`${String(col.field ?? col.header)}-${i}`}
          field={col.field as any}
          header={col.header as any}
          body={col.body as any}
          className={col.className}
          style={col.style}
        />
      ))}
    </DataTable>
  );
}

