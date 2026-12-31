"use client";

import { useMemo, useState } from "react";
import { Chart, Dropdown } from "@/lib/primereact";
import { SectionCard } from "@/components/prime/form-layout";

export type PeriodKey = "today" | "d7" | "d15" | "month" | "year";

export type ServiceAgg = {
  /** Nombre del servicio individual */
  name: string;
  /** Ingresos del servicio en el periodo (COP, ya en pesos enteros) */
  revenue: number;
  /** Unidades vendidas (suma de qty) */
  qty: number;
};

export type PeriodData = {
  /** Ingresos totales del periodo */
  revenue: number;
  /** Servicios ordenados de mayor a menor ingreso */
  services: ServiceAgg[];
};

export type RevenueChartLabels = {
  title: string;
  subtitle: string;
  totalRevenue: string;
  topService: string;
  unitsSold: string; // ej. "vendidos"
  revenueAxis: string;
  noData: string;
  periods: Record<PeriodKey, string>;
};

const PERIOD_ORDER: PeriodKey[] = ["today", "d7", "d15", "month", "year"];

const cop = new Intl.NumberFormat("es-CO", {
  style: "currency",
  currency: "COP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

/** Máximo de barras a mostrar; el resto se agrupa para no saturar la gráfica. */
const MAX_BARS = 8;

export function DashboardRevenueChart({
  data,
  labels,
}: Readonly<{
  data: Record<PeriodKey, PeriodData>;
  labels: RevenueChartLabels;
}>) {
  const [period, setPeriod] = useState<PeriodKey>("today");

  const current = data[period];
  const top = current.services[0];

  const { chartData, chartOptions } = useMemo(() => {
    // Tomar el top de servicios y agrupar el sobrante.
    const services = current.services;
    const head = services.slice(0, MAX_BARS);
    const rest = services.slice(MAX_BARS);
    const restRevenue = rest.reduce((s, x) => s + x.revenue, 0);

    const labelsArr = head.map((s) => s.name);
    const valuesArr = head.map((s) => s.revenue);
    if (restRevenue > 0) {
      labelsArr.push(`+${rest.length}`);
      valuesArr.push(restRevenue);
    }

    const style =
      typeof window !== "undefined"
        ? getComputedStyle(document.documentElement)
        : null;
    const read = (v: string, fb: string) =>
      style?.getPropertyValue(v).trim() ? `hsl(${style.getPropertyValue(v).trim()})` : fb;

    const primary = read("--primary", "#6366f1");
    const secondary = read("--secondary", "#8b5cf6");
    const textColor = read("--foreground", "#334155");
    const muted = read("--muted-foreground", "#64748b");
    const grid = read("--border", "rgba(148,163,184,0.25)");

    // Resaltar la barra del servicio top.
    const colors = valuesArr.map((_, i) => (i === 0 ? primary : secondary));

    return {
      chartData: {
        labels: labelsArr,
        datasets: [
          {
            label: labels.revenueAxis,
            data: valuesArr,
            backgroundColor: colors,
            borderRadius: 8,
            maxBarThickness: 56,
          },
        ],
      },
      chartOptions: {
        maintainAspectRatio: false,
        responsive: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx: { parsed: { y: number } }) => cop.format(ctx.parsed.y),
            },
          },
        },
        scales: {
          x: {
            ticks: { color: muted, font: { weight: 600 } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: {
              color: muted,
              callback: (v: number | string) =>
                cop.format(typeof v === "number" ? v : Number(v)),
            },
            grid: { color: grid },
          },
        },
        color: textColor,
      },
    };
  }, [current, labels.revenueAxis]);

  const periodOptions = PERIOD_ORDER.map((k) => ({
    label: labels.periods[k],
    value: k,
  }));

  return (
    <SectionCard
      title={labels.title}
      description={labels.subtitle}
      headerRight={
        <Dropdown
          value={period}
          options={periodOptions}
          onChange={(e) => setPeriod(e.value as PeriodKey)}
          className="w-full sm:w-15rem"
        />
      }
      dividedHeader
    >
      <div className="grid! grid-cols-1! gap-4 lg:grid-cols-3!">
        {/* KPIs */}
        <div className="flex flex-col gap-4 lg:col-span-1">
          <div className="border-round-xl border border-border/70 bg-card/60 p-4">
            <p className="m-0 text-sm font-semibold text-color-secondary">
              {labels.totalRevenue}
            </p>
            <p className="m-0 mt-2 text-2xl font-extrabold text-900">
              {cop.format(current.revenue)}
            </p>
          </div>

          <div className="border-round-xl border border-border/70 bg-card/60 p-4">
            <p className="m-0 text-sm font-semibold text-color-secondary">
              {labels.topService}
            </p>
            {top ? (
              <>
                <p className="m-0 mt-2 text-lg font-extrabold text-900">{top.name}</p>
                <p className="m-0 mt-1 text-sm text-color-secondary">
                  {cop.format(top.revenue)} · {top.qty} {labels.unitsSold}
                </p>
              </>
            ) : (
              <p className="m-0 mt-2 text-sm text-color-secondary">{labels.noData}</p>
            )}
          </div>
        </div>

        {/* Gráfica */}
        <div className="lg:col-span-2">
          {current.services.length > 0 ? (
            <div style={{ height: "20rem" }}>
              <Chart type="bar" data={chartData} options={chartOptions} />
            </div>
          ) : (
            <div className="flex h-full min-h-[16rem] align-items-center justify-content-center text-color-secondary">
              {labels.noData}
            </div>
          )}
        </div>
      </div>
    </SectionCard>
  );
}
