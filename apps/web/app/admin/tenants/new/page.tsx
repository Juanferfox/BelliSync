"use client";

import { useState, useRef, useCallback } from "react";
import Image from "next/image";
import { Card, InputText, Password, Button, Message } from "@/lib/primereact";
import { createTenantWithOwner, generateSlug } from "./actions";
import { useToast } from "@/components/prime-provider";

export default function NewTenantPage() {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    slug: string;
    ownerEmail: string;
    ownerName: string;
    password: string;
    dashboardUrl: string;
    logoUrl?: string;
  } | null>(null);

  const [slug, setSlug] = useState("");
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const handleBusinessNameBlur = useCallback(async (e: React.FocusEvent<HTMLInputElement>) => {
    const val = e.target.value.trim();
    if (val && !slug) {
      const generated = await generateSlug(val);
      setSlug(generated);
    }
  }, [slug]);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setLogoPreview(url);
  };

  const copyToClipboard = () => {
    if (!result) return;
    const text = `BelliSync — credenciales de acceso\nURL: ${result.dashboardUrl}\nEmail: ${result.ownerEmail}\nPassword: ${result.password}`;
    navigator.clipboard.writeText(text);
    toast.show({ severity: "success", summary: "Copiado", detail: "Credenciales copiadas al portapapeles", life: 3000 });
  };

  const resetForm = () => {
    setResult(null);
    setError(null);
    setSlug("");
    setLogoPreview(null);
    formRef.current?.reset();
  };

  if (result) {
    return (
      <div className="mx-auto max-w-2xl">
        <h1 className="mb-4 text-2xl font-bold">Tenant creado</h1>
        <Message severity="success" text="El tenant se creó correctamente." className="mb-3 w-full" />

        <Card className="mb-3">
          <div className="flex flex-column gap-3">
            {result.logoUrl && (
              <div className="flex align-items-center gap-3">
                <Image
                  src={result.logoUrl}
                  alt="Logo"
                  width={56}
                  height={56}
                  className="rounded-xl object-contain"
                  style={{ background: "var(--surface-100)" }}
                />
                <div>
                  <p className="m-0 font-bold">{result.ownerName}</p>
                  <p className="m-0 text-sm text-color-secondary">{result.slug}.vitalsyncapp.cloud</p>
                </div>
              </div>
            )}
            <div className="grid! grid-cols-1! gap-2 sm:grid-cols-2!">
              <div className="rounded-xl bg-surface-100 p-3">
                <p className="m-0 text-xs text-color-secondary">URL</p>
                <a href={result.dashboardUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-primary no-underline">
                  {result.dashboardUrl}
                </a>
              </div>
              <div className="rounded-xl bg-surface-100 p-3">
                <p className="m-0 text-xs text-color-secondary">Email</p>
                <p className="m-0 text-sm font-semibold">{result.ownerEmail}</p>
              </div>
              <div className="rounded-xl bg-surface-100 p-3">
                <p className="m-0 text-xs text-color-secondary">Contraseña temporal</p>
                <p className="m-0 font-mono text-sm font-semibold">{result.password}</p>
              </div>
              <div className="rounded-xl bg-surface-100 p-3">
                <p className="m-0 text-xs text-color-secondary">Propietario</p>
                <p className="m-0 text-sm font-semibold">{result.ownerName}</p>
              </div>
            </div>
          </div>
        </Card>

        <div className="flex gap-2">
          <Button label="Copiar credenciales" icon="pi pi-copy" onClick={copyToClipboard} />
          <Button label="Crear otro" outlined onClick={resetForm} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-1 text-2xl font-bold">Crear tenant</h1>
      <p className="mb-4 text-sm text-color-secondary">
        Se creará el negocio, el subdominio y el usuario propietario con contraseña temporal.
      </p>

      <Card>
        <form
          ref={formRef}
          action={async (formData) => {
            formData.set("slug", slug);
            setLoading(true);
            setError(null);
            const res = await createTenantWithOwner(formData);
            if (res && "error" in res) {
              const msg =
                typeof res.error === "string"
                  ? res.error
                  : Object.values(res.error ?? {}).flat().join(", ");
              setError(msg);
            } else if (res && "success" in res) {
              setResult(res);
              toast.show({ severity: "success", summary: "Tenant creado", detail: `${res.slug}.vitalsyncapp.cloud`, life: 5000 });
            }
            setLoading(false);
          }}
          className="flex flex-column gap-4"
        >
          {/* Logo */}
          <div>
            <p className="mb-2 text-sm font-semibold">Logo del negocio</p>
            <div className="flex align-items-center gap-4">
              <div
                className="flex align-items-center justify-content-center overflow-hidden rounded-2xl border-2 border-dashed"
                style={{
                  width: 80,
                  height: 80,
                  borderColor: "var(--border)",
                  background: logoPreview ? "transparent" : "var(--surface-100)",
                  cursor: "pointer",
                }}
                onClick={() => fileInputRef.current?.click()}
              >
                {logoPreview ? (
                  <img
                    src={logoPreview}
                    alt="Preview"
                    style={{ width: "100%", height: "100%", objectFit: "contain" }}
                  />
                ) : (
                  <i className="pi pi-image text-2xl text-color-secondary" />
                )}
              </div>
              <div>
                <Button
                  type="button"
                  label={logoPreview ? "Cambiar logo" : "Subir logo"}
                  icon="pi pi-upload"
                  outlined
                  size="small"
                  onClick={() => fileInputRef.current?.click()}
                />
                <p className="mt-1 mb-0 text-xs text-color-secondary">
                  PNG, JPG o SVG. Se adaptará al tamaño del logo.
                </p>
              </div>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              name="logo"
              accept="image/*"
              className="hidden"
              onChange={handleLogoChange}
            />
          </div>

          <div className="border-top-1 surface-border" />

          {/* Propietario */}
          <div>
            <p className="mb-3 text-sm font-semibold text-color-secondary uppercase" style={{ letterSpacing: "0.05em" }}>
              Datos del propietario
            </p>
            <div className="grid! grid-cols-1! gap-3 sm:grid-cols-2!">
              <div className="field mb-0">
                <label htmlFor="firstName" className="mb-2 block text-sm font-medium">Nombre</label>
                <InputText id="firstName" name="firstName" required className="w-full" placeholder="Juan" />
              </div>
              <div className="field mb-0">
                <label htmlFor="lastName" className="mb-2 block text-sm font-medium">Apellido</label>
                <InputText id="lastName" name="lastName" required className="w-full" placeholder="García" />
              </div>
              <div className="field mb-0 sm:col-span-2">
                <label htmlFor="ownerEmail" className="mb-2 block text-sm font-medium">Correo electrónico</label>
                <InputText id="ownerEmail" name="ownerEmail" type="email" required className="w-full" placeholder="juan@clinica.com" />
              </div>
            </div>
          </div>

          <div className="border-top-1 surface-border" />

          {/* Negocio */}
          <div>
            <p className="mb-3 text-sm font-semibold text-color-secondary uppercase" style={{ letterSpacing: "0.05em" }}>
              Datos del negocio
            </p>
            <div className="flex flex-column gap-3">
              <div className="field mb-0">
                <label htmlFor="businessName" className="mb-2 block text-sm font-medium">Nombre del negocio</label>
                <InputText
                  id="businessName"
                  name="businessName"
                  required
                  className="w-full"
                  placeholder="Clínica Bienestar"
                  onBlur={handleBusinessNameBlur}
                />
              </div>
              <div className="field mb-0">
                <label htmlFor="slug" className="mb-2 block text-sm font-medium">Subdominio</label>
                <div className="p-inputgroup">
                  <InputText
                    id="slug"
                    name="slug"
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                    required
                    pattern="[a-z0-9-]+"
                    minLength={3}
                    maxLength={63}
                    placeholder="clinica-bienestar"
                    className="w-full"
                  />
                  <span className="p-inputgroup-addon text-sm">.vitalsyncapp.cloud</span>
                </div>
                <small className="text-xs text-color-secondary">Se auto-genera desde el nombre del negocio. Solo letras, números y guiones.</small>
              </div>
            </div>
          </div>

          <div className="border-top-1 surface-border" />

          {/* Contraseña */}
          <div>
            <p className="mb-3 text-sm font-semibold text-color-secondary uppercase" style={{ letterSpacing: "0.05em" }}>
              Acceso inicial
            </p>
            <div className="field mb-0">
              <label htmlFor="password" className="mb-2 block text-sm font-medium">Contraseña temporal</label>
              <Password
                inputId="password"
                name="password"
                required
                feedback={false}
                toggleMask
                inputClassName="w-full"
                className="w-full"
                placeholder="Mínimo 8 caracteres"
              />
              <small className="text-xs text-color-secondary">
                El usuario deberá cambiarla en su primer inicio de sesión.
              </small>
            </div>
          </div>

          {error && <Message severity="error" text={error} className="w-full" />}

          <Button
            type="submit"
            label={loading ? "Creando..." : "Crear tenant"}
            disabled={loading}
            icon={loading ? "pi pi-spin pi-spinner" : "pi pi-plus"}
            className="w-full"
          />
        </form>
      </Card>
    </div>
  );
}
