"use client";

import { useState } from "react";
import { InputText, InputTextarea, InputNumber, InputSwitch } from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";

/**
 * Schema esperado (subset de JSON Schema):
 *   {
 *     "type": "object",
 *     "properties": {
 *       "<key>": { "type": "string"|"number"|"boolean", "title": "...", "format"?: "textarea" }
 *     },
 *     "required"?: ["<key>"]
 *   }
 */
export type FormSchema = {
  type?: string;
  properties?: Record<
    string,
    {
      type: "string" | "number" | "boolean";
      title?: string;
      format?: "textarea" | "text";
      placeholder?: string;
    }
  >;
  required?: string[];
};

export type FormValues = Record<string, string | number | boolean>;

export function FormRenderer({
  schema,
  values,
  onChange,
}: {
  schema: FormSchema;
  values: FormValues;
  onChange: (next: FormValues) => void;
}) {
  const props = schema.properties ?? {};
  const required = new Set(schema.required ?? []);

  const set = (k: string, v: string | number | boolean) => {
    onChange({ ...values, [k]: v });
  };

  return (
    <div className="grid! grid-cols-1! gap-4 md:grid-cols-2!">
      {Object.entries(props).map(([key, def]) => {
        const label = def.title ?? key;
        const isReq = required.has(key);
        const id = `field-${key}`;

        if (def.type === "boolean") {
          return (
            <label
              key={key}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 px-3 py-2 md:col-span-2!"
            >
              <span className="text-sm font-medium">
                {label}
                {isReq && " *"}
              </span>
              <InputSwitch
                checked={!!values[key]}
                onChange={(e) => set(key, !!e.value)}
              />
            </label>
          );
        }

        const span = def.format === "textarea" ? "md:col-span-2!" : "";

        return (
          <div key={key} className={span}>
            <FormField label={`${label}${isReq ? " *" : ""}`} htmlFor={id}>
              {def.type === "number" ? (
                <InputNumber
                  inputId={id}
                  value={(values[key] as number) ?? null}
                  onValueChange={(e) => set(key, e.value ?? 0)}
                  className="w-full"
                />
              ) : def.format === "textarea" ? (
                <InputTextarea
                  id={id}
                  value={(values[key] as string) ?? ""}
                  onChange={(e) => set(key, e.target.value)}
                  rows={3}
                  className="w-full"
                />
              ) : (
                <InputText
                  id={id}
                  value={(values[key] as string) ?? ""}
                  onChange={(e) => set(key, e.target.value)}
                  placeholder={def.placeholder ?? ""}
                  className="w-full"
                />
              )}
            </FormField>
          </div>
        );
      })}
    </div>
  );
}

/** Valida que todos los `required` tengan valor no vacío. */
export function validateRequired(
  schema: FormSchema,
  values: FormValues,
): string[] {
  const missing: string[] = [];
  for (const key of schema.required ?? []) {
    const v = values[key];
    if (v === undefined || v === null || v === "" || v === false) {
      missing.push(schema.properties?.[key]?.title ?? key);
    }
  }
  return missing;
}
