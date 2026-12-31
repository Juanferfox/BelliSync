"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * Features del plan del tenant, disponibles para client components (p. ej.
 * ocultar el export a Excel en Starter). El gate de seguridad real sigue
 * siendo server-side (requireFeature); esto es solo UI.
 *
 * Sin provider (área /admin, marketing) el hook devuelve `true`: esas zonas
 * no están sujetas a planes.
 */
const PlanFeaturesCtx = createContext<readonly string[] | null>(null);

export function PlanFeaturesProvider({
  features,
  children,
}: {
  features: readonly string[];
  children: ReactNode;
}) {
  return (
    <PlanFeaturesCtx.Provider value={features}>
      {children}
    </PlanFeaturesCtx.Provider>
  );
}

export function usePlanFeature(feature: string): boolean {
  const features = useContext(PlanFeaturesCtx);
  if (features === null) return true;
  return features.includes(feature);
}
