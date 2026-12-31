import {
  db,
  bookings,
  staff,
  locations,
  availabilityRules,
  timeOff,
} from "@vitalsync/db";
import { and, eq, gt, lt, ne, isNull } from "drizzle-orm";
import { requireTenantAccess } from "@/lib/require-tenant-access";
import { getLocale } from "@/lib/locale";
import { getT, type TranslationKey } from "@/lib/i18n";
import { Card } from "@/lib/primereact";
import { PageMain } from "@/components/prime/form-layout";
import AgendaShell from "@/components/calendar/AgendaShell";
import type {
  AgendaBooking,
  AgendaFilters,
  AgendaTimeOff,
  AvailabilityByStaffDay,
} from "@/components/calendar/types";
import {
  DEFAULT_BUSINESS_TZ,
  dayOfWeekInTz,
  localToUtc,
} from "@/lib/booking/timezone";
import { addDaysYmd, utcToLocalParts } from "@/lib/date-utils";

const DAY_MS = 24 * 60 * 60 * 1000;

/** "09:00[:ss]" → minutos desde medianoche. */
function timeToMinutes(time: string): number {
  const [h = 0, m = 0] = time.split(":").map(Number);
  return h * 60 + m;
}

const VIEWS = ["day", "week", "list"] as const;

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{
    date?: string;
    view?: string;
    location?: string;
    staff?: string;
    status?: string;
  }>;
}) {
  const ctx = await requireTenantAccess();
  if (!ctx) return null;
  const locale = await getLocale();
  const t = getT(locale);
  const intlLocale = locale === "es" ? "es-CO" : "en-US";
  const sp = await searchParams;

  // ── Sedes y TZ ───────────────────────────────────────────────────────────
  const locationList = await db.query.locations.findMany({
    where: and(eq(locations.tenantId, ctx.tenantId), eq(locations.isActive, true)),
    columns: { id: true, name: true, timezone: true },
    orderBy: (l, { asc }) => [asc(l.name)],
  });
  const selectedLocation =
    locationList.find((l) => l.id === sp.location) ?? locationList[0] ?? null;
  const tz = selectedLocation?.timezone || DEFAULT_BUSINESS_TZ;

  const todayYmd = utcToLocalParts(new Date(), tz).ymd;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : todayYmd;
  const view = (VIEWS as readonly string[]).includes(sp.view ?? "")
    ? (sp.view as (typeof VIEWS)[number])
    : "day";
  const statusFilter = sp.status ?? "active";

  // ── Staff visible ────────────────────────────────────────────────────────
  const staffMembers = await db.query.staff.findMany({
    where: and(
      eq(staff.tenantId, ctx.tenantId),
      eq(staff.isActive, true),
      isNull(staff.deletedAt),
    ),
    columns: { id: true, name: true, locationId: true },
    orderBy: (s, { asc }) => [asc(s.name)],
  });

  // Staff de la sede (el filtro de profesional concreto lo aplica el shell).
  const visibleStaff = staffMembers.filter(
    (s) =>
      !selectedLocation || !s.locationId || s.locationId === selectedLocation.id,
  );

  // ── Rango visible según vista ────────────────────────────────────────────
  let rangeStartYmd = date;
  let dayCount = 1;
  if (view === "week") {
    // Lunes de la semana de `date` (semana lunes→domingo).
    const dow = dayOfWeekInTz(date, tz); // 0=domingo
    const sinceMonday = (dow + 6) % 7;
    rangeStartYmd = addDaysYmd(date, -sinceMonday);
    dayCount = 7;
  } else if (view === "list") {
    dayCount = 30;
  }

  const dayList = Array.from({ length: dayCount }, (_, i) =>
    addDaysYmd(rangeStartYmd, i),
  );
  const rangeStart = localToUtc(rangeStartYmd, "00:00", tz);
  const rangeEnd = new Date(rangeStart.getTime() + dayCount * DAY_MS);

  // ── Citas del rango ──────────────────────────────────────────────────────
  const statusCondition =
    statusFilter === "all"
      ? undefined
      : statusFilter === "active"
        ? ne(bookings.status, "cancelled")
        : eq(bookings.status, statusFilter as typeof bookings.status.enumValues[number]);

  const bookingList = await db.query.bookings.findMany({
    where: and(
      eq(bookings.tenantId, ctx.tenantId),
      lt(bookings.startAt, rangeEnd),
      gt(bookings.endAt, rangeStart),
      statusCondition,
      selectedLocation ? eq(bookings.locationId, selectedLocation.id) : undefined,
    ),
    orderBy: (b, { asc }) => [asc(b.startAt)],
    with: {
      client: { columns: { name: true, phone: true, email: true, id: true } },
      services: { with: { service: { columns: { name: true } } } },
    },
  });

  const staffMap = new Map(staffMembers.map((s) => [s.id, s.name]));

  const agendaBookings: AgendaBooking[] = bookingList.map((b) => {
    const start = utcToLocalParts(b.startAt, tz);
    const end = utcToLocalParts(b.endAt, tz);
    // Si cruza medianoche, se ancla al día de inicio.
    const endMin = end.ymd === start.ymd ? end.minutes : 24 * 60;
    return {
      id: b.id,
      staffId: b.staffId,
      staffName: staffMap.get(b.staffId) ?? "—",
      status: b.status,
      clientId: b.client?.id ?? null,
      clientName: b.client?.name ?? null,
      clientPhone: b.client?.phone ?? null,
      clientEmail: b.client?.email ?? null,
      services: b.services
        .map((s) => s.service?.name)
        .filter((n): n is string => !!n),
      notes: b.notes ?? null,
      startIso: b.startAt.toISOString(),
      endIso: b.endAt.toISOString(),
      dayYmd: start.ymd,
      startMin: start.minutes,
      endMin,
    };
  });

  // ── Disponibilidad por staff y día ───────────────────────────────────────
  const rules = await db
    .select()
    .from(availabilityRules)
    .where(eq(availabilityRules.tenantId, ctx.tenantId));

  const availability: AvailabilityByStaffDay = {};
  for (const s of visibleStaff) {
    const staffDays: Record<string, { start: number; end: number }[]> = {};
    availability[s.id] = staffDays;
    for (const day of dayList) {
      const dow = dayOfWeekInTz(day, tz);
      const noonUtc = localToUtc(day, "12:00", tz);
      const windows = rules
        .filter(
          (r) =>
            (r.staffId == null || r.staffId === s.id) &&
            (r.locationId == null ||
              !selectedLocation ||
              r.locationId === selectedLocation.id) &&
            r.dayOfWeek === dow &&
            (!r.validFrom || r.validFrom <= noonUtc) &&
            (!r.validUntil || r.validUntil >= noonUtc),
        )
        .map((r) => ({
          start: timeToMinutes(r.startTime),
          end: timeToMinutes(r.endTime),
        }));
      staffDays[day] = windows;
    }
  }

  // ── Time off del rango, convertido a bloques por día ─────────────────────
  const offs = await db
    .select()
    .from(timeOff)
    .where(
      and(
        eq(timeOff.tenantId, ctx.tenantId),
        lt(timeOff.startAt, rangeEnd),
        gt(timeOff.endAt, rangeStart),
      ),
    );

  const agendaTimeOff: AgendaTimeOff[] = [];
  for (const off of offs) {
    for (const day of dayList) {
      const dayStartUtc = localToUtc(day, "00:00", tz);
      const dayEndUtc = new Date(dayStartUtc.getTime() + DAY_MS);
      if (off.startAt >= dayEndUtc || off.endAt <= dayStartUtc) continue;
      const startMin =
        off.startAt <= dayStartUtc ? 0 : utcToLocalParts(off.startAt, tz).minutes;
      const endMin =
        off.endAt >= dayEndUtc ? 24 * 60 : utcToLocalParts(off.endAt, tz).minutes;
      agendaTimeOff.push({
        id: `${off.id}:${day}`,
        staffId: off.staffId,
        dayYmd: day,
        startMin,
        endMin: Math.max(endMin, startMin + 15),
        reason: off.reason,
      });
    }
  }

  // ── Rango horario de la grilla: SIEMPRE las 24 horas ─────────────────────
  // El día completo es visible con scroll vertical; la grilla auto-centra el
  // scroll en la hora útil (ahora / inicio de la jornada) al montar.
  const gridStartMin = 0;
  const gridEndMin = 24 * 60;

  // ── Etiquetas de fecha (formateadas en server con la TZ de la sede) ──────
  const noon = localToUtc(date, "12:00", tz);
  const dayLabelFmt = new Intl.DateTimeFormat(intlLocale, {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: tz,
  });
  const shortFmt = new Intl.DateTimeFormat(intlLocale, {
    day: "2-digit",
    month: "short",
    timeZone: tz,
  });
  const weekDayFmt = new Intl.DateTimeFormat(intlLocale, {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: tz,
  });

  let dateLabel = dayLabelFmt.format(noon);
  if (view === "week") {
    const weekEndYmd = addDaysYmd(rangeStartYmd, 6);
    dateLabel = `${shortFmt.format(localToUtc(rangeStartYmd, "12:00", tz))} – ${shortFmt.format(
      localToUtc(weekEndYmd, "12:00", tz),
    )}`;
  }

  const weekDays =
    view === "week"
      ? dayList.map((d) => ({
          ymd: d,
          label: weekDayFmt.format(localToUtc(d, "12:00", tz)),
        }))
      : [];

  const filters: AgendaFilters = {
    date,
    view,
    locationId: selectedLocation?.id ?? "",
    staffId:
      sp.staff && visibleStaff.some((s) => s.id === sp.staff)
        ? sp.staff
        : null,
    status: statusFilter,
  };

  const appBase = process.env.NEXT_PUBLIC_APP_URL ?? "https://vitalsyncapp.cloud";
  const bookingUrl = `${appBase.replace(/\/$/, "")}/book/${ctx.tenantSlug}`;

  const labelKeys: TranslationKey[] = [
    "calendar.today",
    "calendar.week",
    "calendar.new-booking",
    "calendar.empty",
    "calendar.no-appointments",
    "calendar.day",
    "calendar.list",
    "calendar.unavailable",
    "calendar.share-link",
    "calendar.copy",
    "calendar.location",
    "calendar.professional",
    "calendar.booking-status",
    "calendar.all-staff",
    "calendar.status-active",
    "calendar.status-all",
    "calendar.status-pending",
    "calendar.status-confirmed",
    "calendar.status-in_progress",
    "calendar.status-completed",
    "calendar.status-no_show",
    "calendar.time",
    "calendar.services",
    "calendar.client-optional",
    "calendar.notes-optional",
    "calendar.create",
    "calendar.cancel",
    "calendar.quick-error",
    "calendar.move-error",
    "calendar.move-success",
  ];
  const labels = Object.fromEntries(
    labelKeys.map((k) => [k.replace("calendar.", ""), t(k)]),
  );

  return (
    <PageMain>
      <section className="mx-auto w-full max-w-[1600px] px-4 py-4">
        <div className="mb-4">
          <p className="m-0 text-sm font-semibold text-primary">
            {t("calendar.eyebrow")}
          </p>
          <h1 className="m-0 mt-1 text-2xl font-extrabold text-900 md:text-3xl">
            {t("calendar.title")}
          </h1>
        </div>

        <Card
          className="
            overflow-hidden rounded-[24px]
            border border-border/70
            bg-card/90
            shadow-[var(--app-shadow)]
            backdrop-blur-xl
          "
          pt={{
            body: { className: "p-0" },
            content: { className: "p-0" },
          }}
        >
          <AgendaShell
            filters={filters}
            staffList={visibleStaff.map((s) => ({ id: s.id, name: s.name }))}
            locations={locationList.map((l) => ({ id: l.id, name: l.name }))}
            bookings={agendaBookings}
            availability={availability}
            timeOff={agendaTimeOff}
            gridStartMin={gridStartMin}
            gridEndMin={gridEndMin}
            tz={tz}
            todayYmd={todayYmd}
            dateLabel={dateLabel}
            weekDays={weekDays}
            bookingUrl={bookingUrl}
            locale={intlLocale}
            labels={labels}
          />
        </Card>
      </section>
    </PageMain>
  );
}
