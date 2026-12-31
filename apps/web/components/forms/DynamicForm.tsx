"use client";

import { useState } from "react";
import { Button } from "@/lib/primereact";
import { InputText, InputTextarea } from "@/lib/primereact";

interface JsonSchema {
  type: string;
  title?: string;
  properties?: Record<string, { type: string; title?: string; format?: string }>;
}

export default function DynamicForm({
  schema,
  onSubmit,
}: {
  schema: JsonSchema;
  onSubmit: (data: Record<string, string>) => void;
}) {
  const [values, setValues] = useState<Record<string, string>>({});

  if (!schema.properties) return null;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
      }}
      className="space-y-4"
    >
      {Object.entries(schema.properties).map(([key, prop]) => (
        <fieldset key={key} className="fieldset">
          <legend className="fieldset-legend">{prop.title ?? key}</legend>
          {prop.format === "textarea" ? (
            <InputTextarea
              value={values[key] ?? ""}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
              className="w-full"
              rows={3}
            />
          ) : prop.type === "number" ? (
            <InputText
              type="number"
              value={values[key] ?? ""}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
              className="w-full"
            />
          ) : (
            <InputText
              type="text"
              value={values[key] ?? ""}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
              className="w-full"
            />
          )}
        </fieldset>
      ))}
      <Button type="submit">Submit</Button>
    </form>
  );
}
