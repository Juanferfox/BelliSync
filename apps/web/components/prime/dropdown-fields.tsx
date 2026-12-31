"use client";

import * as React from "react";
import { Dropdown } from "@/lib/primereact";
import { cn } from "@/lib/utils";

export type PrimeOption<T extends string | number = string> = Readonly<{
  label: string;
  value: T;
}>;

export function PrimeDropdownField<T extends string | number = string>({
  name,
  options,
  defaultValue,
  placeholder = "Selecciona...",
  required,
  disabled,
  className,
  filter,
}: Readonly<{
  name: string;
  options: readonly PrimeOption<T>[];
  defaultValue?: T | "" | null;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  filter?: boolean;
}>) {
  const [value, setValue] = React.useState<T | null>(() => {
    if (defaultValue === "" || defaultValue == null) return null;
    return defaultValue as T;
  });

  return (
    <>
      <Dropdown
        value={value}
        options={options as any}
        optionLabel="label"
        optionValue="value"
        onChange={(e) => setValue((e.value as T | null) ?? null)}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        filter={filter}
        className={cn("w-full", className)}
      />
      <input type="hidden" name={name} value={value == null ? "" : String(value)} />
    </>
  );
}
