"use client";

import { useState } from "react";
import { Column, DataTable, Message, Tag } from "@/lib/primereact";
import { TableToolbar } from "@/components/prime/table-toolbar";

export type ClientSupplyTotal = {
  supplyId: string;
  name: string;
  qtyLabel: string;
};

export type ClientSupplyMovement = {
  id: string;
  date: string;
  supplyName: string;
  qtyLabel: string;
  serviceName: string | null;
  sourceLabel: string;
  costLabel: string;
  note: string | null;
};

export type PackageCostRow = {
  clientPackageId: string;
  name: string;
  paidLabel: string;
  costLabel: string;
  marginLabel: string;
  /** Porción del precio cobrado que se fue en insumos. */
  pct: number | null;
  /** Movimientos del paquete cuyo insumo no tiene precio cargado. */
  unpriced: number;
};

/**
 * Semáforo del margen. Los cortes son una convención de producto, no una
 * verdad contable: por encima del 50% del precio en insumos el negocio suele
 * estar en problemas incluso antes de contar mano de obra y arriendo.
 */
function pctSeverity(pct: number): "success" | "warning" | "danger" {
  if (pct < 30) return "success";
  if (pct < 50) return "warning";
  return "danger";
}

/**
 * Insumos gastados en un cliente, con costo. Responde a la pregunta de si cabe
 * otro insumo más en un paquete o si ya se está comiendo la ganancia.
 */
export function ClientSupplyHistory({
  totals,
  movements,
  packages,
  totalCostLabel,
  unpricedCount,
  labels,
}: {
  totals: ClientSupplyTotal[];
  movements: ClientSupplyMovement[];
  packages: PackageCostRow[];
  totalCostLabel: string;
  unpricedCount: number;
  labels: {
    empty: string;
    totalsTitle: string;
    detailTitle: string;
    packagesTitle: string;
    date: string;
    supply: string;
    qty: string;
    service: string;
    source: string;
    cost: string;
    totalCost: string;
    income: string;
    margin: string;
    pctOfPrice: string;
    unpricedWarning: string;
  };
}) {
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState("");

  if (movements.length === 0) {
    return <p className="m-0 text-sm text-color-secondary">{labels.empty}</p>;
  }

  const term = search.trim().toLowerCase();
  const filtered = term
    ? movements.filter((m) =>
        [m.date, m.supplyName, m.qtyLabel, m.serviceName, m.sourceLabel, m.costLabel, m.note]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(term)),
      )
    : movements;
  const shown = expanded ? filtered : filtered.slice(0, 8);

  return (
    <div className="flex flex-column gap-4">
      {/* El dato incompleto se avisa: un margen calculado sobre insumos sin
          precio se ve mejor de lo que es. */}
      {unpricedCount > 0 && (
        <Message
          severity="warn"
          text={`${labels.unpricedWarning} (${unpricedCount})`}
          className="w-full justify-content-start"
        />
      )}

      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs uppercase text-color-secondary">{labels.totalCost}</span>
        <span className="text-xl font-bold">{totalCostLabel}</span>
      </div>

      {packages.length > 0 && (
        <div>
          <p className="m-0 mb-2 text-xs font-bold uppercase text-color-secondary">
            {labels.packagesTitle}
          </p>
          <div className="flex flex-column gap-2">
            {packages.map((p) => (
              <div
                key={p.clientPackageId}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="m-0 truncate text-sm font-bold">{p.name}</p>
                  <p className="m-0 text-xs text-color-secondary">
                    {labels.income}: {p.paidLabel} · {labels.cost}: {p.costLabel}
                    {p.unpriced > 0 && ` · ${p.unpriced} sin precio`}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <p className="m-0 text-xs text-color-secondary">{labels.margin}</p>
                    <p className="m-0 text-sm font-bold">{p.marginLabel}</p>
                  </div>
                  {p.pct !== null && (
                    <Tag
                      severity={pctSeverity(p.pct)}
                      value={`${p.pct}% ${labels.pctOfPrice}`}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="m-0 mb-2 text-xs font-bold uppercase text-color-secondary">
          {labels.totalsTitle}
        </p>
        <div className="flex flex-wrap gap-2">
          {totals.map((t) => (
            <Tag
              key={t.supplyId}
              severity="info"
              value={`${t.name}: ${t.qtyLabel}`}
              className="text-sm"
            />
          ))}
        </div>
      </div>

      <div className="min-w-0 overflow-x-auto">
        <p className="m-0 mb-2 text-xs font-bold uppercase text-color-secondary">
          {labels.detailTitle}
        </p>
        <TableToolbar globalFilter={search} onGlobalFilterChange={setSearch} />
        <DataTable
          value={shown}
          dataKey="id"
          className="vs-table"
          size="small"
          responsiveLayout="scroll"
        >
          <Column field="date" header={labels.date} />
          <Column field="supplyName" header={labels.supply} />
          <Column field="qtyLabel" header={labels.qty} />
          <Column field="costLabel" header={labels.cost} />
          <Column
            header={labels.service}
            body={(r: ClientSupplyMovement) => r.serviceName ?? "—"}
          />
          <Column field="sourceLabel" header={labels.source} />
        </DataTable>

        {!term && movements.length > 8 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-2 cursor-pointer border-none bg-transparent p-0 text-sm font-medium text-primary underline"
          >
            {expanded ? "Ver menos" : `Ver los ${movements.length} movimientos`}
          </button>
        )}
      </div>
    </div>
  );
}
