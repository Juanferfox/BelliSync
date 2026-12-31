import type { ReactNode } from "react";

/** Tarjeta KPI de reportes (server-safe, sin estado). */
export function StatCard({
  label,
  value,
  sub,
  icon,
  tone = "default",
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  icon?: string;
  tone?: "default" | "success" | "danger" | "warning";
}) {
  const toneCls = {
    default: "text-900",
    success: "text-green-500",
    danger: "text-red-500",
    warning: "text-yellow-500",
  }[tone];

  return (
    <div className="rounded-2xl border border-border/70 bg-card/90 p-4 shadow-[var(--app-shadow)]">
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 text-xs font-bold uppercase tracking-wide text-muted-foreground">
          {label}
        </p>
        {icon && <i className={`pi ${icon} text-primary`} />}
      </div>
      <p className={`m-0 mt-2 text-2xl font-extrabold ${toneCls}`}>{value}</p>
      {sub && <p className="m-0 mt-1 text-xs text-color-secondary">{sub}</p>}
    </div>
  );
}
