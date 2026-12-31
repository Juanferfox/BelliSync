"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { Button, Message } from "@/lib/primereact";
import {
  getBookingByToken,
  cancelByClientToken,
  getSlotsForReschedule,
  rescheduleBooking,
  type BookingDetail,
} from "./actions";
import { formatMoney, type CurrencyCode } from "@/lib/money";

const CANCEL_HOURS_LIMIT = 5;

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  confirmed: { label: "Confirmada",  color: "var(--green-500)" },
  pending:   { label: "Pendiente",   color: "var(--yellow-500)" },
  cancelled: { label: "Cancelada",   color: "var(--red-500)" },
  completed: { label: "Completada",  color: "var(--blue-500)" },
  no_show:   { label: "No asistió",  color: "var(--purple-500)" },
};

function toUTC(iso: string, opts: Intl.DateTimeFormatOptions) {
  return new Date(iso).toLocaleString("es-CO", { ...opts, timeZone: "UTC" });
}
function formatDate(iso: string) {
  return toUTC(iso, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}
function formatTime(iso: string) {
  return toUTC(iso, { hour: "2-digit", minute: "2-digit" });
}
function formatPrice(cents: number, currency: CurrencyCode) {
  return formatMoney(cents, currency);
}

// Today in UTC yyyy-mm-dd
function todayUTC() {
  return new Date().toISOString().split("T")[0]!;
}

function Skeleton() {
  return (
    <main className="flex min-h-screen align-items-center justify-content-center surface-ground px-3 py-6">
      <div className="w-full max-w-lg">
        <div className="flex justify-content-center mb-5">
          <div className="w-10rem h-2rem border-round surface-300" />
        </div>
        <div className="border-round-2xl surface-card shadow-2 p-5">
          <div className="w-8rem h-1rem border-round surface-200 mb-4" />
          <div className="w-full h-1rem border-round surface-200 mb-2" />
          <div className="w-full h-3rem border-round surface-200 mt-4" />
        </div>
      </div>
    </main>
  );
}

// ── Reschedule picker ─────────────────────────────────────────────────────────
function ReschedulePicker({
  booking,
  onDone,
  onBack,
}: {
  booking: BookingDetail;
  onDone: (newStart: string) => void;
  onBack: () => void;
}) {
  const [date, setDate] = useState(todayUTC());
  const [slots, setSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSlots([]);
    setSelected(null);
    setLoadingSlots(true);
    getSlotsForReschedule(booking.id, date).then((res) => {
      if (Array.isArray(res)) setSlots(res);
      else setError(res.error);
      setLoadingSlots(false);
    });
  }, [booking.id, date]);

  const handleConfirm = async () => {
    if (!selected) return;
    setSaving(true);
    setError(null);
    const res = await rescheduleBooking(booking.id, selected);
    setSaving(false);
    if ("error" in res) { setError(res.error); return; }
    onDone(selected);
  };

  // Navigate days
  const changeDay = (delta: number) => {
    const d = new Date(date + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + delta);
    setDate(d.toISOString().split("T")[0]!);
  };

  const dayLabel = new Date(date + "T00:00:00Z").toLocaleDateString("es-CO", {
    weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
  });

  return (
    <div>
      {/* Header */}
      <div className="flex align-items-center gap-2 mb-4">
        <button
          onClick={onBack}
          className="border-none bg-transparent cursor-pointer p-0 text-color-secondary flex align-items-center gap-1 text-sm"
        >
          <span className="pi pi-arrow-left" style={{ fontSize: "0.8rem" }} />
          Volver
        </button>
      </div>

      <h3 className="text-lg font-bold text-color m-0 mb-1">Elige una nueva fecha y hora</h3>
      <p className="text-sm text-color-secondary m-0 mb-4">
        Profesional: <span className="font-semibold">{booking.staffName}</span> · {booking.serviceName}
      </p>

      {/* Day selector */}
      <div className="flex align-items-center justify-content-between mb-3">
        <Button
          icon="pi pi-chevron-left"
          rounded outlined size="small"
          onClick={() => changeDay(-1)}
          disabled={date <= todayUTC()}
        />
        <span className="text-sm font-semibold text-color capitalize">{dayLabel}</span>
        <Button
          icon="pi pi-chevron-right"
          rounded outlined size="small"
          onClick={() => changeDay(1)}
        />
      </div>

      {/* Slots */}
      {loadingSlots && (
        <p className="text-sm text-color-secondary text-center py-3">Cargando horarios...</p>
      )}

      {!loadingSlots && slots.length === 0 && (
        <div
          className="border-round-xl p-4 text-center"
          style={{ background: "var(--surface-ground)" }}
        >
          <span className="pi pi-calendar-times text-2xl text-color-secondary mb-2 block" />
          <p className="text-sm text-color-secondary m-0">No hay horarios disponibles este día</p>
        </div>
      )}

      {!loadingSlots && slots.length > 0 && (
        <div className="grid! mb-4" style={{ gap: "0.5rem" }}>
          {slots.map((slot) => {
            const isSelected = selected === slot;
            const isCurrent = slot === booking.startAt;
            return (
              <div key={slot} className="col-4 p-0" style={{ padding: "0.25rem" }}>
                <button
                  onClick={() => setSelected(isSelected ? null : slot)}
                  disabled={isCurrent}
                  className="w-full border-round-xl py-2 px-1 text-sm font-semibold cursor-pointer transition-all"
                  style={{
                    border: isSelected
                      ? "2px solid var(--primary-color)"
                      : "1.5px solid var(--surface-border)",
                    background: isSelected
                      ? "color-mix(in srgb, var(--primary-color) 12%, transparent)"
                      : isCurrent
                      ? "var(--surface-200)"
                      : "var(--surface-card)",
                    color: isSelected
                      ? "var(--primary-color)"
                      : isCurrent
                      ? "var(--text-color-secondary)"
                      : "var(--text-color)",
                    opacity: isCurrent ? 0.5 : 1,
                  }}
                >
                  {formatTime(slot)}
                  {isCurrent && <span className="block text-xs font-normal">(actual)</span>}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {error && <Message severity="error" text={error} className="w-full mb-3" />}

      {selected && (
        <div
          className="border-round-xl p-3 mb-3 flex align-items-center justify-content-between"
          style={{ background: "color-mix(in srgb, var(--primary-color) 8%, transparent)", border: "1px solid color-mix(in srgb, var(--primary-color) 20%, transparent)" }}
        >
          <div>
            <p className="text-xs text-color-secondary m-0">Nueva hora seleccionada</p>
            <p className="text-sm font-bold text-color m-0 capitalize">
              {formatDate(selected)} · {formatTime(selected)}
            </p>
          </div>
          <span className="pi pi-check-circle text-primary text-xl" />
        </div>
      )}

      <Button
        className="w-full"
        icon="pi pi-check"
        label={saving ? "Guardando..." : "Confirmar reagendamiento"}
        disabled={!selected || saving}
        onClick={handleConfirm}
      />
    </div>
  );
}

// ── Main content ──────────────────────────────────────────────────────────────
function ManageContent() {
  const sp = useSearchParams();
  const token = sp.get("token") ?? "";

  const [booking, setBooking] = useState<BookingDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fetching, setFetching] = useState(true);
  const [view, setView] = useState<"detail" | "reschedule" | "rescheduled" | "cancelled">("detail");
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [newSlot, setNewSlot] = useState<string | null>(null);

  useEffect(() => {
    if (!token) { setFetching(false); return; }
    getBookingByToken(token).then((res) => {
      if ("error" in res) setError(res.error);
      else setBooking(res);
      setFetching(false);
    });
  }, [token]);

  const handleCancel = async () => {
    if (!booking) return;
    setCancelling(true);
    setCancelError(null);
    const res = await cancelByClientToken(booking.id);
    setCancelling(false);
    if ("error" in res) { setCancelError(res.error); }
    else {
      setBooking({ ...booking, status: "cancelled" });
      setView("cancelled");
    }
    setShowConfirm(false);
  };

  const handleRescheduleDone = (slot: string) => {
    setNewSlot(slot);
    setView("rescheduled");
    if (booking) setBooking({ ...booking, startAt: slot });
  };

  if (fetching) return <Skeleton />;

  const statusMeta = booking
    ? (STATUS_LABELS[booking.status] ?? { label: booking.status, color: "var(--surface-500)" })
    : null;
  const hoursUntil = booking
    ? (new Date(booking.startAt).getTime() - Date.now()) / 3_600_000
    : 0;
  const canAct = booking?.status === "confirmed" && hoursUntil >= CANCEL_HOURS_LIMIT;
  const tooLate = booking?.status === "confirmed" && hoursUntil > 0 && hoursUntil < CANCEL_HOURS_LIMIT;

  return (
    <main
      className="flex min-h-screen align-items-center justify-content-center surface-ground px-3 py-6"
      style={{
        background:
          "radial-gradient(circle at top right, color-mix(in srgb, var(--primary-color) 10%, transparent), transparent 40%), var(--surface-ground)",
      }}
    >
      <div className="w-full max-w-lg">
        {/* Logo */}
        <div className="flex justify-content-center align-items-center gap-2 mb-5">
          <Image src="/brand/logo-color.png" alt="BelliSync" width={32} height={32} className="h-8 w-auto" priority />
          <span className="text-xl font-extrabold" style={{ color: "var(--text-color)" }}>
            {booking?.tenantName ?? "BelliSync"}
          </span>
        </div>

        {/* Card */}
        <div
          className="border-round-2xl shadow-3 overflow-hidden"
          style={{ background: "var(--surface-card)", border: "1px solid var(--surface-border)" }}
        >
          {/* ── Error / no token ── */}
          {(error || !token) && (
            <div className="p-5 text-center">
              <span className="pi pi-exclamation-circle text-4xl text-red-400 mb-3 block" />
              <p className="text-color font-semibold m-0 mb-1">
                {!token ? "Enlace inválido" : "No encontramos tu cita"}
              </p>
              <p className="text-color-secondary text-sm m-0 mb-4">
                {error ?? "El enlace que usaste no es válido o expiró."}
              </p>
              <Link href="/" className="text-primary text-sm no-underline font-medium">
                ← Volver al inicio
              </Link>
            </div>
          )}

          {/* ── Booking card ── */}
          {booking && (
            <>
              {/* Status banner */}
              {view !== "reschedule" && (
                <div
                  className="px-5 py-3 flex align-items-center gap-2"
                  style={{
                    background: `color-mix(in srgb, ${statusMeta!.color} 9%, transparent)`,
                    borderBottom: `1px solid color-mix(in srgb, ${statusMeta!.color} 19%, transparent)`,
                  }}
                >
                  <span
                    className="border-circle inline-block"
                    style={{ width: 10, height: 10, background: statusMeta!.color, flexShrink: 0 }}
                  />
                  <span className="text-sm font-semibold" style={{ color: statusMeta!.color }}>
                    Cita {statusMeta!.label}
                  </span>
                </div>
              )}

              <div className="p-5">
                {/* ── Detail view ── */}
                {view === "detail" && (
                  <>
                    <h2 className="text-xl font-extrabold text-color m-0 mb-1">{booking.serviceName}</h2>
                    <p className="text-color-secondary text-sm m-0 mb-4 capitalize">
                      {formatDate(booking.startAt)}
                    </p>

                    {/* Info grid */}
                    <div
                      className="border-round-xl p-3 mb-4"
                      style={{ background: "var(--surface-ground)" }}
                    >
                      <InfoRow icon="pi-clock" label="Hora" value={`${formatTime(booking.startAt)} – ${formatTime(booking.endAt)}`} />
                      <InfoRow icon="pi-user" label="Profesional" value={booking.staffName} />
                      <InfoRow icon="pi-map-marker" label="Sede" value={booking.locationName} />
                      {booking.durationMinutes > 0 && (
                        <InfoRow icon="pi-stopwatch" label="Duración" value={`${booking.durationMinutes} min`} />
                      )}
                      {booking.priceCents > 0 && (
                        <InfoRow icon="pi-tag" label="Valor" value={formatPrice(booking.priceCents, booking.currency)} />
                      )}
                    </div>

                    {tooLate && (
                      <Message
                        severity="warn"
                        text={`Solo quedan ${Math.round(hoursUntil * 10) / 10}h para tu cita. Ya no es posible modificarla.`}
                        className="w-full mb-3"
                      />
                    )}

                    {cancelError && (
                      <Message severity="error" text={cancelError} className="w-full mb-3" />
                    )}

                    {canAct && (
                      <div className="flex flex-column gap-2">
                        <Button
                          className="w-full"
                          icon="pi pi-calendar"
                          label="Reagendar cita"
                          onClick={() => setView("reschedule")}
                        />

                        {!showConfirm && (
                          <Button
                            severity="danger" outlined
                            className="w-full"
                            icon="pi pi-times-circle"
                            label="Cancelar cita"
                            onClick={() => setShowConfirm(true)}
                          />
                        )}

                        {showConfirm && (
                          <div
                            className="border-round-xl p-4"
                            style={{ background: "var(--red-50)", border: "1px solid var(--red-200)" }}
                          >
                            <p className="text-sm font-semibold text-color m-0 mb-1">¿Confirmar cancelación?</p>
                            <p className="text-sm text-color-secondary m-0 mb-3">Esta acción no se puede deshacer.</p>
                            <div className="flex gap-2">
                              <Button
                                severity="danger" size="small"
                                label={cancelling ? "Cancelando..." : "Sí, cancelar"}
                                disabled={cancelling}
                                onClick={handleCancel}
                                className="flex-1"
                              />
                              <Button
                                outlined size="small"
                                label="Volver"
                                onClick={() => setShowConfirm(false)}
                                className="flex-1"
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {(booking.status === "cancelled" || booking.status === "completed" || booking.status === "no_show") && booking.tenantSlug && booking.locationSlug && (
                      <Link href={`/book/${booking.tenantSlug}/${booking.locationSlug}`} className="no-underline">
                        <Button className="w-full" icon="pi pi-calendar-plus" label="Agendar nueva cita" />
                      </Link>
                    )}
                  </>
                )}

                {/* ── Reschedule view ── */}
                {view === "reschedule" && (
                  <ReschedulePicker
                    booking={booking}
                    onDone={handleRescheduleDone}
                    onBack={() => setView("detail")}
                  />
                )}

                {/* ── Success: rescheduled ── */}
                {view === "rescheduled" && newSlot && (
                  <div className="text-center py-2">
                    <span
                      className="inline-flex align-items-center justify-content-center border-circle mb-4"
                      style={{ width: 56, height: 56, background: "color-mix(in srgb, var(--primary-color) 15%, transparent)" }}
                    >
                      <span className="pi pi-check text-2xl text-primary" />
                    </span>
                    <h3 className="text-xl font-extrabold text-color m-0 mb-2">¡Cita reagendada!</h3>
                    <p className="text-sm text-color-secondary m-0 mb-4">
                      Tu nueva cita quedó para el{" "}
                      <span className="font-semibold capitalize">{formatDate(newSlot)}</span>
                      {" "}a las <span className="font-semibold">{formatTime(newSlot)}</span>.
                    </p>
                    <Button
                      outlined
                      label="Ver detalle"
                      icon="pi pi-arrow-left"
                      onClick={() => setView("detail")}
                      className="w-full"
                    />
                  </div>
                )}

                {/* ── Success: cancelled ── */}
                {view === "cancelled" && (
                  <div className="text-center py-2">
                    <span
                      className="inline-flex align-items-center justify-content-center border-circle mb-4"
                      style={{ width: 56, height: 56, background: "var(--red-50)" }}
                    >
                      <span className="pi pi-times text-2xl" style={{ color: "var(--red-500)" }} />
                    </span>
                    <h3 className="text-xl font-extrabold text-color m-0 mb-2">Cita cancelada</h3>
                    <p className="text-sm text-color-secondary m-0 mb-4">
                      Tu cita fue cancelada exitosamente.
                    </p>
                    {booking.tenantSlug && booking.locationSlug && (
                      <Link href={`/book/${booking.tenantSlug}/${booking.locationSlug}`} className="no-underline">
                        <Button className="w-full" icon="pi pi-calendar-plus" label="Agendar nueva cita" />
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-color-secondary mt-4 m-0">
          Powered by{" "}
          <Link href="https://vitalsyncapp.cloud" className="text-primary no-underline font-medium">
            BelliSync
          </Link>
        </p>
      </div>
    </main>
  );
}

function InfoRow({ icon, label, value }: { icon: string; label: string; value: string }) {
  return (
    <div className="flex align-items-start gap-3 mb-3 last:mb-0">
      <span className={`pi ${icon} text-primary mt-1`} style={{ fontSize: "0.9rem", flexShrink: 0 }} />
      <div>
        <p className="text-xs text-color-secondary m-0">{label}</p>
        <p className="text-sm font-semibold text-color m-0 capitalize">{value}</p>
      </div>
    </div>
  );
}

export default function ManagePage() {
  return (
    <Suspense fallback={<Skeleton />}>
      <ManageContent />
    </Suspense>
  );
}
