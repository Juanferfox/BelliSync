"use client";

import { useState, useTransition } from "react";
import { saveBranding } from "./actions";
import type { TenantBranding } from "@/lib/theme";

function hexToHsl(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  let h = 0,
    s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      case b:
        h = ((r - g) / d + 4) / 6;
        break;
    }
  }
  return `${Math.round(h * 360)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`;
}

function hslToHex(hsl: string): string {
  const [h, s, l] = hsl.split(" ").map((v) => parseFloat(v));
  const sl = (s ?? 0) / 100,
    ll = (l ?? 0) / 100;
  const a = sl * Math.min(ll, 1 - ll);
  const f = (n: number) => {
    const k = (n + (h ?? 0) / 30) % 12;
    const color = ll - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

const FONT_OPTIONS = [
  { value: "", label: "Sistema (por defecto)" },
  { value: "Inter", label: "Inter" },
  { value: "Poppins", label: "Poppins" },
  { value: "Montserrat", label: "Montserrat" },
  { value: "Nunito", label: "Nunito" },
  { value: "Lato", label: "Lato" },
  { value: "Open Sans", label: "Open Sans" },
  { value: "Raleway", label: "Raleway" },
  { value: "Roboto", label: "Roboto" },
  { value: "Playfair Display", label: "Playfair Display" },
];

interface BrandingEditorProps {
  branding: TenantBranding;
}

export function BrandingEditor({ branding }: BrandingEditorProps) {
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [appName, setAppName] = useState(branding.appName ?? "");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(branding.logoUrl ?? null);
  const [primaryHex, setPrimaryHex] = useState(hslToHex(branding.primaryHsl));
  const [secondaryHex, setSecondaryHex] = useState(hslToHex(branding.secondaryHsl));
  const [accentHex, setAccentHex] = useState(
    branding.accentHsl ? hslToHex(branding.accentHsl) : "#6366f1",
  );
  const [backgroundHex, setBackgroundHex] = useState(
    branding.backgroundHsl ? hslToHex(branding.backgroundHsl) : "#f8fafc",
  );
  const [fontFamily, setFontFamily] = useState(branding.fontFamily ?? "");
  const [radiusRem, setRadiusRem] = useState(parseFloat(branding.radiusRem ?? "0.5"));

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaved(false);
    setError(null);

    const fd = new FormData();
    fd.set("appName", appName);
    // Conserva el logo actual solo si no subieron uno nuevo y no lo quitaron.
    fd.set("currentLogoUrl", !logoFile && logoPreview ? (branding.logoUrl ?? "") : "");
    if (logoFile) fd.set("logo", logoFile);
    fd.set("primaryHsl", hexToHsl(primaryHex));
    fd.set("secondaryHsl", hexToHsl(secondaryHex));
    fd.set("accentHsl", hexToHsl(accentHex));
    fd.set("backgroundHsl", hexToHsl(backgroundHex));
    fd.set("fontFamily", fontFamily);
    fd.set("radiusRem", radiusRem.toFixed(2));

    startTransition(async () => {
      const result = await saveBranding(fd);
      if (result && "error" in result) {
        setError(result.error);
      } else {
        setSaved(true);
      }
    });
  }

  const previewBg = backgroundHex;
  const previewPrimary = primaryHex;
  const previewRadius = `${radiusRem}rem`;
  const previewName = appName || "Mi Negocio";
  const previewFont = fontFamily || "inherit";

  return (
    <form onSubmit={handleSubmit}>
      <div className="grid! min-w-0 gap-6 lg:grid-cols-2!">
        {/* Left: form */}
        <div className="min-w-0 space-y-5">
          {/* App name */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">
              Nombre del negocio
            </label>
            <input
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              placeholder="Ej: Clínica Bienestar"
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>

          {/* Logo */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-medium text-muted-foreground">
              Logo del negocio
            </label>
            <div className="flex min-w-0 items-center gap-4">
              <div
                className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40"
              >
                {logoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoPreview}
                    alt="Logo"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <i className="pi pi-image text-xl text-muted-foreground" />
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    if (f && f.size > 150 * 1024) {
                      setError(
                        "El logo no debe superar 150KB. Usa un PNG optimizado o un SVG.",
                      );
                      e.target.value = "";
                      return;
                    }
                    setError(null);
                    setLogoFile(f);
                    setLogoPreview(f ? URL.createObjectURL(f) : (branding.logoUrl ?? null));
                  }}
                  className="w-full min-w-0 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[hsl(var(--primary))] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-white hover:file:opacity-90"
                />
                <span className="text-[11px] text-muted-foreground">
                  PNG, JPG, SVG o WEBP · máx 150KB · se muestra en el menú lateral
                </span>
                {logoPreview && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoFile(null);
                      setLogoPreview(null);
                    }}
                    className="self-start text-[11px] text-red-500 hover:underline"
                  >
                    Quitar logo
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Colors */}
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Colores
            </p>
            <div className="grid! grid-cols-2! gap-3">
              {[
                { label: "Color primario", value: primaryHex, setter: setPrimaryHex },
                { label: "Color secundario", value: secondaryHex, setter: setSecondaryHex },
                { label: "Color de acento", value: accentHex, setter: setAccentHex },
                { label: "Color de fondo", value: backgroundHex, setter: setBackgroundHex },
              ].map(({ label, value, setter }) => (
                <div key={label} className="flex flex-col gap-1">
                  <label className="text-xs font-medium text-muted-foreground">{label}</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={value}
                      onChange={(e) => setter(e.target.value)}
                      className="size-8 cursor-pointer rounded border border-border bg-transparent p-0.5"
                    />
                    <span className="font-mono text-xs text-muted-foreground">{value}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Font */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">Tipografía</label>
            <select
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
            >
              {FONT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Border radius */}
          <div className="flex flex-col gap-1">
            <label className="text-xs font-medium text-muted-foreground">
              Border radius:{" "}
              <span className="font-mono font-semibold">{radiusRem.toFixed(2)}rem</span>
            </label>
            <input
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={radiusRem}
              onChange={(e) => setRadiusRem(parseFloat(e.target.value))}
              className="w-full accent-[hsl(var(--primary))]"
            />
            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>Cuadrado</span>
              <span>Redondeado</span>
            </div>
          </div>

          {/* Submit */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={isPending}
              className="rounded-lg bg-[hsl(var(--primary))] px-4 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {isPending ? "Guardando..." : "Guardar cambios"}
            </button>
            {saved && (
              <span className="text-sm text-green-600">Cambios guardados</span>
            )}
            {error && <span className="text-sm text-red-500">{error}</span>}
          </div>
        </div>

        {/* Right: live preview */}
        <div className="flex flex-col gap-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Vista previa
          </p>
          <div
            className="rounded-2xl border border-border/60 p-6 shadow-sm"
            style={{
              backgroundColor: previewBg,
              fontFamily: previewFont,
            }}
          >
            {/* App header mock */}
            <div className="mb-4 flex items-center gap-2">
              <div
                className="flex size-8 items-center justify-center text-xs font-bold text-white"
                style={{
                  backgroundColor: previewPrimary,
                  borderRadius: previewRadius,
                }}
              >
                {previewName.charAt(0).toUpperCase()}
              </div>
              <span
                className="text-sm font-bold"
                style={{ fontFamily: previewFont }}
              >
                {previewName}
              </span>
            </div>

            {/* Sample card */}
            <div
              className="mb-4 border border-border/40 bg-white/80 p-4 shadow-sm"
              style={{ borderRadius: previewRadius }}
            >
              <p className="mb-1 text-xs font-semibold text-gray-500">
                Panel administrativo
              </p>
              <p className="text-sm text-gray-700">
                Aquí verás el contenido de tu aplicación con esta identidad visual.
              </p>
            </div>

            {/* Sample button */}
            <button
              type="button"
              className="text-sm font-medium text-white"
              style={{
                backgroundColor: previewPrimary,
                borderRadius: previewRadius,
                padding: "0.5rem 1.25rem",
              }}
            >
              Agendar cita
            </button>
          </div>

          <p className="text-[11px] text-muted-foreground">
            Esta vista previa es aproximada. Los cambios se verán en toda la aplicación tras guardar.
          </p>
        </div>
      </div>
    </form>
  );
}
