"use client";

import { useState } from "react";
import { Card } from "@/lib/primereact";
import { BookingModal, type BookingDetail } from "./BookingModal";
import { formatTime, formatDay } from "@/lib/date-utils";

interface BookingEvent {
  id: string;
  title: string;
  start: string;
  end: string;
  status: string;
  staffId: string;
  staffName: string;
  bookingId: string;
  clientName: string | null;
  clientPhone: string | null;
  clientEmail: string | null;
  services: string[];
  notes: string | null;
}

const STATUS_STYLES: Record<string, string> = {
  confirmed:   "bg-primary text-primary-foreground",
  pending:     "bg-yellow-500 text-white",
  in_progress: "bg-green-500 text-white",
  completed:   "bg-gray-500 text-white",
  no_show:     "bg-red-500 text-white",
  cancelled:   "bg-red-300 text-white",
};


export default function CalendarView({
  bookings,
  staffMembers,
  labels,
}: {
  bookings: BookingEvent[];
  staffMembers: { id: string; name: string }[];
  labels: { empty: string; noAppointments: string };
}) {
  const [selected, setSelected] = useState<BookingDetail | null>(null);

  const byStaff = new Map<string, BookingEvent[]>();
  for (const b of bookings) {
    const list = byStaff.get(b.staffId) ?? [];
    list.push(b);
    byStaff.set(b.staffId, list);
  }

  if (staffMembers.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
        {labels.empty}
      </div>
    );
  }

  return (
    <>
      <div className="grid! grid-cols-1! gap-4 p-4 md:grid-cols-2! lg:grid-cols-3! xl:grid-cols-4!">
        {staffMembers.map((staff) => {
          const list = byStaff.get(staff.id) ?? [];

          const byDay = new Map<string, BookingEvent[]>();
          for (const b of list) {
            const key = new Date(b.start).toISOString().slice(0, 10);
            const arr = byDay.get(key) ?? [];
            arr.push(b);
            byDay.set(key, arr);
          }
          const dayKeys = Array.from(byDay.keys()).sort();

          return (
            <Card key={staff.id}>
              <div>
                <h3 className="m-0 mb-3 text-sm font-bold">{staff.name}</h3>

                {list.length === 0 ? (
                  <div className="py-1 text-xs text-muted-foreground">
                    {labels.noAppointments}
                  </div>
                ) : (
                  <div className="flex flex-column gap-3">
                    {dayKeys.map((day) => (
                      <div key={day}>
                        <p className="m-0 mb-1 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                          {formatDay(new Date(day + "T00:00:00"))}
                        </p>
                        <div className="flex flex-column gap-1">
                          {byDay.get(day)!.map((b) => {
                            const statusCls =
                              STATUS_STYLES[b.status] ?? "bg-gray-400 text-white";
                            return (
                              <button
                                key={b.id}
                                type="button"
                                onClick={() =>
                                  setSelected({
                                    id: b.id,
                                    staffName: staff.name,
                                    clientName: b.clientName,
                                    clientPhone: b.clientPhone,
                                    clientEmail: b.clientEmail,
                                    services: b.services,
                                    start: b.start,
                                    end: b.end,
                                    status: b.status,
                                    notes: b.notes,
                                  })
                                }
                                className={`w-full text-left rounded px-2 py-1.5 text-xs ${statusCls} cursor-pointer hover:opacity-90 transition-opacity`}
                              >
                                <div className="font-bold">
                                  {formatTime(b.start)} – {formatTime(b.end)}
                                </div>
                                {b.clientName && (
                                  <div className="mt-0.5 truncate font-medium">
                                    {b.clientName}
                                  </div>
                                )}
                                {b.clientPhone && (
                                  <div className="flex items-center gap-1 truncate text-[11px] opacity-90">
                                    <i className="pi pi-phone text-[10px]" />
                                    {b.clientPhone}
                                  </div>
                                )}
                                {b.services.length > 0 && (
                                  <div className="mt-0.5 truncate text-[11px] opacity-90">
                                    {b.services.join(", ")}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <BookingModal
        booking={selected}
        onClose={() => setSelected(null)}
      />
    </>
  );
}
