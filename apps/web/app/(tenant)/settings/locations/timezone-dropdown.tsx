"use client";

import { useState } from "react";
import { Dropdown } from "@/lib/primereact";
import { SUPPORTED_TIMEZONES, DEFAULT_TIMEZONE } from "@/lib/timezones";

export function TimezoneDropdown({ defaultValue }: { defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue ?? DEFAULT_TIMEZONE);

  return (
    <>
      <input type="hidden" name="timezone" value={value} />
      <Dropdown
        value={value}
        options={SUPPORTED_TIMEZONES}
        onChange={(e) => setValue(e.value as string)}
        filter
        filterPlaceholder="Buscar zona..."
        className="w-full"
      />
    </>
  );
}
