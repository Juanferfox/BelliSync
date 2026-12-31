"use client";

import type { CSSProperties } from "react";
import type { AgendaBooking } from "./types";
import { STATUS_STYLES, minutesToLabel } from "./constants";

/**
 * Tarjeta de cita posicionada de forma absoluta dentro de una columna de la
 * grilla. El padre calcula top/height/left/width; aquí solo se pinta.
 */
export function AppointmentCard({
  booking,
  style,
  onClick,
  draggable = false,
  onDragStart,
  onDragEnd,
}: {
  booking: AgendaBooking;
  style: CSSProperties;
  onClick: () => void;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: (e: React.DragEvent) => void;
}) {
  const statusCls = STATUS_STYLES[booking.status] ?? "bg-gray-400 text-white";
  const compact = typeof style.height === "number" && style.height < 40;

  return (
    <button
      type="button"
      onClick={onClick}
      draggable={draggable}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      style={style}
      className={`
        absolute overflow-hidden rounded-md px-1.5 py-1 text-left text-[11px]
        leading-tight shadow-sm ring-1 ring-black/10 ${statusCls}
        cursor-pointer transition-opacity hover:opacity-90 hover:z-20
        ${draggable ? "active:cursor-grabbing" : ""}
      `}
      title={`${minutesToLabel(booking.startMin)} – ${minutesToLabel(booking.endMin)}${
        booking.clientName ? ` · ${booking.clientName}` : ""
      }${booking.services.length ? ` · ${booking.services.join(", ")}` : ""}`}
    >
      <span className="block truncate font-bold">
        {minutesToLabel(booking.startMin)}
        {!compact && <> – {minutesToLabel(booking.endMin)}</>}
        {compact && booking.clientName ? (
          <span className="font-medium"> · {booking.clientName}</span>
        ) : null}
      </span>
      {!compact && booking.clientName && (
        <span className="block truncate font-medium">{booking.clientName}</span>
      )}
      {!compact && booking.services.length > 0 && (
        <span className="block truncate opacity-90">
          {booking.services.join(", ")}
        </span>
      )}
    </button>
  );
}
