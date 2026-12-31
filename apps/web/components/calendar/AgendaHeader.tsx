"use client";

import { Button } from "@/lib/primereact";

export type AgendaView = "day" | "week" | "list";

/** Botón de icono plano (sin chrome de botón): solo el glifo + hover sutil. */
function IconAction({
  icon,
  label,
  onClick,
  spin = false,
  className = "",
}: {
  icon: string;
  label: string;
  onClick: () => void;
  spin?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`
        flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg
        border-0 bg-transparent p-0 text-color-secondary transition-colors
        hover:bg-primary/10 hover:text-primary ${className}
      `}
    >
      <i className={`pi ${icon} ${spin ? "pi-spin" : ""} text-sm`} />
    </button>
  );
}

export function AgendaHeader({
  dateLabel,
  view,
  isToday,
  refreshing,
  labels,
  onToday,
  onPrev,
  onNext,
  onViewChange,
  onRefresh,
  onNewBooking,
  onToggleSidebar,
}: {
  dateLabel: string;
  view: AgendaView;
  isToday: boolean;
  refreshing?: boolean;
  labels: {
    today: string;
    day: string;
    week: string;
    list: string;
    newBooking: string;
  };
  onToday: () => void;
  onPrev: () => void;
  onNext: () => void;
  onViewChange: (v: AgendaView) => void;
  onRefresh: () => void;
  onNewBooking: () => void;
  onToggleSidebar?: () => void;
}) {
  const views: { value: AgendaView; label: string }[] = [
    { value: "day", label: labels.day },
    { value: "week", label: labels.week },
    { value: "list", label: labels.list },
  ];

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border/70 bg-card/80 px-3 py-2.5 md:px-4">
      {onToggleSidebar && (
        <IconAction
          icon="pi-bars"
          label="Filtros"
          onClick={onToggleSidebar}
          className="lg:hidden!"
        />
      )}

      <Button
        type="button"
        label={labels.today}
        size="small"
        outlined={!isToday}
        onClick={onToday}
      />

      <span className="flex items-center gap-0.5">
        <IconAction icon="pi-chevron-left" label="Anterior" onClick={onPrev} />
        <IconAction icon="pi-chevron-right" label="Siguiente" onClick={onNext} />
      </span>

      <h2 className="m-0 text-sm font-bold capitalize text-900 md:text-base">
        {dateLabel}
      </h2>

      <span className="ml-auto flex items-center gap-1.5">
        <IconAction
          icon="pi-refresh"
          label="Actualizar"
          onClick={onRefresh}
          spin={!!refreshing}
        />

        <span className="hidden items-center overflow-hidden rounded-lg border border-border/70 sm:flex">
          {views.map((v) => (
            <button
              key={v.value}
              type="button"
              onClick={() => onViewChange(v.value)}
              className={`cursor-pointer border-0 px-3 py-1.5 text-xs font-semibold transition-colors ${
                view === v.value
                  ? "bg-primary text-primary-foreground"
                  : "bg-transparent text-color-secondary hover:bg-gray-100 dark:hover:bg-gray-800"
              }`}
            >
              {v.label}
            </button>
          ))}
        </span>

        <Button
          type="button"
          icon="pi pi-plus"
          label={labels.newBooking}
          size="small"
          onClick={onNewBooking}
        />
      </span>
    </div>
  );
}
