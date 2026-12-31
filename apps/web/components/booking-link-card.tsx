"use client";

import { useState } from "react";
import { Button } from "@/lib/primereact";

export function BookingLinkCard({
  url,
  labels,
}: {
  url: string;
  labels: {
    title: string;
    desc: string;
    copy: string;
    copied: string;
    open: string;
    share: string;
  };
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: seleccionar el texto si clipboard no está disponible.
    }
  };

  const waText = encodeURIComponent(`¡Reserva tu cita aquí! ${url}`);

  return (
    <div
      className="relative overflow-hidden rounded-[20px] p-5"
      style={{
        border: "1px solid color-mix(in srgb, hsl(var(--primary)) 30%, transparent)",
        background: "color-mix(in srgb, hsl(var(--primary)) 6%, var(--surface-section, #fff))",
      }}
    >
      <div className="flex items-center gap-2">
        <i className="pi pi-link" style={{ color: "hsl(var(--primary))" }} />
        <p className="m-0 font-bold text-foreground">{labels.title}</p>
      </div>
      <p className="m-0 mt-1 text-sm text-muted-foreground">{labels.desc}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
        />
        <Button
          label={copied ? labels.copied : labels.copy}
          icon={copied ? "pi pi-check" : "pi pi-copy"}
          onClick={copy}
          size="small"
        />
      </div>

      <div className="mt-2 flex flex-wrap gap-2">
        <a href={url} target="_blank" rel="noopener noreferrer">
          <Button label={labels.open} icon="pi pi-external-link" text size="small" />
        </a>
        <a
          href={`https://wa.me/?text=${waText}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          <Button label={labels.share} icon="pi pi-whatsapp" text size="small" />
        </a>
      </div>
    </div>
  );
}
