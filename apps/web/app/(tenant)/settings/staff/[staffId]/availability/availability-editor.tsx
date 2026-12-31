"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Button, InputText, InputSwitch } from "@/lib/primereact";
import { saveAvailability } from "./actions";

const DAY_LABELS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
const DAY_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const DAYS = [1, 2, 3, 4, 5, 6, 0]; // Lun→Sáb→Dom para que arranque por lunes

type DayState = { enabled: boolean; start: string; end: string };

export function AvailabilityEditor({
  staffId,
  initial,
  labels,
}: {
  staffId: string;
  initial: Record<number, { startTime: string; endTime: string } | null>;
  labels: {
    enabled: string;
    start: string;
    end: string;
    save: string;
    cancel: string;
    closed: string;
  };
}) {
  const [days, setDays] = useState<Record<number, DayState>>(() => {
    const out: Record<number, DayState> = {} as Record<number, DayState>;
    for (const d of DAYS) {
      const r = initial[d];
      out[d] = {
        enabled: !!r,
        start: r?.startTime.slice(0, 5) ?? "09:00",
        end: r?.endTime.slice(0, 5) ?? "18:00",
      };
    }
    return out;
  });
  const [pending, startTransition] = useTransition();

  const update = (day: number, patch: Partial<DayState>) =>
    setDays((s) => ({ ...s, [day]: { ...s[day]!, ...patch } }));

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData();
    for (const d of DAYS) {
      const s = days[d]!;
      if (s.enabled) {
        fd.set(`day_${d}_enabled`, "on");
        fd.set(`day_${d}_start`, s.start);
        fd.set(`day_${d}_end`, s.end);
      }
    }
    startTransition(async () => {
      await saveAvailability(staffId, fd);
      // saveAvailability hace redirect a /settings/staff
    });
  };

  return (
    <form onSubmit={onSubmit} className="grid! gap-4">
      <div className="grid! grid-cols-1! gap-3 md:grid-cols-2!">
        {DAYS.map((day) => {
          const s = days[day]!;
          return (
            <div
              key={day}
              className={`
                flex flex-column gap-3 rounded-2xl border p-4 transition-colors
                ${
                  s.enabled
                    ? "border-primary/40 bg-primary/5"
                    : "border-border/70 bg-muted/30"
                }
              `}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span
                    className={`
                      inline-flex h-9 w-[2.25rem] items-center justify-center rounded-full text-xs font-extrabold
                      ${s.enabled ? "bg-primary text-white" : "bg-muted text-muted-foreground"}
                    `}
                  >
                    {DAY_SHORT[day]}
                  </span>
                  <span className="font-bold text-foreground">{DAY_LABELS[day]}</span>
                </div>
                <InputSwitch
                  checked={s.enabled}
                  onChange={(e) => update(day, { enabled: e.value })}
                />
              </div>

              {s.enabled ? (
                <div className="grid! grid-cols-2! gap-3">
                  <label className="flex flex-column gap-1 text-xs font-medium text-muted-foreground">
                    {labels.start}
                    <InputText
                      type="time"
                      value={s.start}
                      onChange={(e) => update(day, { start: e.target.value })}
                      className="w-full"
                    />
                  </label>
                  <label className="flex flex-column gap-1 text-xs font-medium text-muted-foreground">
                    {labels.end}
                    <InputText
                      type="time"
                      value={s.end}
                      onChange={(e) => update(day, { end: e.target.value })}
                      className="w-full"
                    />
                  </label>
                </div>
              ) : (
                <p className="m-0 text-sm text-muted-foreground">{labels.closed}</p>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Link href="/settings/staff">
          <Button type="button" outlined label={labels.cancel} />
        </Link>
        <Button
          type="submit"
          loading={pending}
          disabled={pending}
          icon="pi pi-check"
          label={labels.save}
        />
      </div>
    </form>
  );
}
