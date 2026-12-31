"use client";

import { useState, useTransition } from "react";
import { Button } from "@/lib/primereact";
import { upgradePlan, cancelSubscription } from "./actions";

export function UpgradeButton({
  planId,
  label,
  featured,
  className,
  style,
}: {
  planId: string;
  label: string;
  featured?: boolean;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="w-full">
      <Button
        label={pending ? "Redirigiendo…" : label}
        loading={pending}
        outlined={!featured}
        className={className}
        style={style}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            const result = await upgradePlan(planId, new FormData());
            if ("redirectUrl" in result && result.redirectUrl) {
              window.location.href = result.redirectUrl;
            } else if ("error" in result) {
              setError(result.error);
            }
          });
        }}
      />
      {error && (
        <p role="alert" className="m-0 mt-2 text-center text-sm" style={{ color: "#dc2626" }}>
          {error}
        </p>
      )}
    </div>
  );
}

export function CancelSubscriptionButton({ label, periodEnd }: { label: string; periodEnd: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="shrink-0 text-right">
      <Button
        outlined
        size="small"
        severity="danger"
        label={label}
        loading={pending}
        onClick={() => {
          if (!window.confirm(`¿Cancelar la suscripción? No se renovará y conservas el acceso hasta el ${periodEnd}.`)) return;
          setError(null);
          startTransition(async () => {
            const result = await cancelSubscription();
            if ("error" in result) setError(result.error);
          });
        }}
      />
      {error && (
        <p role="alert" className="m-0 mt-2 max-w-[260px] text-sm" style={{ color: "#dc2626" }}>
          {error}
        </p>
      )}
    </div>
  );
}
