"use client";

import { useState, useTransition } from "react";
import {
  Button,
  Card,
  InputText,
  InputTextarea,
  InputSwitch,
} from "@/lib/primereact";
import { FormField } from "@/components/prime/form-layout";
import { saveLandingConfig } from "./actions";
import { ImageUpload } from "./image-upload";

interface LandingConfig {
  enabled: boolean;
  heroTitle: string | null;
  heroTitleEn: string | null;
  heroSubtitle: string | null;
  heroSubtitleEn: string | null;
  heroImageUrl: string | null;
  mission: string | null;
  missionEn: string | null;
  vision: string | null;
  visionEn: string | null;
  whatsappNumber: string | null;
  whatsappMessage: string | null;
  whatsappMessageEn: string | null;
  contactEmail: string | null;
  address: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
}

export function LandingConfigForm({ config }: { config: LandingConfig | null }) {
  const [enabled, setEnabled] = useState(config?.enabled ?? false);
  const [heroImageUrl, setHeroImageUrl] = useState(config?.heroImageUrl ?? "");
  const [showEn, setShowEn] = useState(false);
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMsg(null);
    const fd = new FormData(e.currentTarget);
    fd.set("enabled", enabled ? "true" : "false");
    startTransition(async () => {
      const res = await saveLandingConfig(fd);
      if ("error" in res) setMsg({ type: "err", text: res.error });
      else setMsg({ type: "ok", text: "Configuración guardada." });
    });
  };

  const v = (k: keyof LandingConfig) => (config?.[k] as string | null) ?? "";

  return (
    <Card
      className="overflow-hidden rounded-[24px] border border-border/70 bg-card/90"
      pt={{ body: { className: "p-0" }, content: { className: "p-0" } }}
    >
      <form onSubmit={onSubmit}>
        {/* Header + switch publicar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-5">
          <div className="min-w-0">
            <h2 className="m-0 text-lg font-extrabold text-900">Información del negocio</h2>
            <p className="m-0 mt-1 text-sm text-color-secondary">
              Misión, visión, banner y contacto que verán tus clientes.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <InputSwitch checked={enabled} onChange={(e) => setEnabled(e.value ?? false)} />
            {enabled ? "Landing publicada" : "Landing oculta"}
          </label>
        </div>

        <div className="grid! gap-5 px-5 py-5">
          {!enabled && (
            <p className="m-0 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Tu landing está oculta. Actívala con el interruptor de arriba cuando esté lista; mientras tanto el enlace público mostrará “no encontrado”.
            </p>
          )}

          {/* HERO */}
          <section className="grid! gap-3">
            <h3 className="m-0 text-sm font-bold uppercase tracking-wide text-color-secondary">
              Portada (Hero)
            </h3>
            <FormField label="Título principal" htmlFor="heroTitle" helpText="Ej: “Tu mejor versión empieza aquí”. Máx 120 caracteres.">
              <InputText id="heroTitle" name="heroTitle" defaultValue={v("heroTitle")} maxLength={120} className="w-full" />
            </FormField>
            <FormField label="Subtítulo" htmlFor="heroSubtitle" helpText="Una frase corta que describa tu negocio.">
              <InputText id="heroSubtitle" name="heroSubtitle" defaultValue={v("heroSubtitle")} maxLength={240} className="w-full" />
            </FormField>
            <input type="hidden" name="heroImageUrl" value={heroImageUrl} />
            <ImageUpload
              value={heroImageUrl}
              onChange={setHeroImageUrl}
              label="Banner de portada (recomendado horizontal, mín. 1600×900)"
              aspect="16 / 9"
            />
          </section>

          {/* MISIÓN / VISIÓN */}
          <section className="grid! gap-3">
            <h3 className="m-0 text-sm font-bold uppercase tracking-wide text-color-secondary">
              Misión y Visión
            </h3>
            <FormField label="Misión" htmlFor="mission">
              <InputTextarea id="mission" name="mission" defaultValue={v("mission")} rows={3} maxLength={2000} className="w-full" autoResize />
            </FormField>
            <FormField label="Visión" htmlFor="vision">
              <InputTextarea id="vision" name="vision" defaultValue={v("vision")} rows={3} maxLength={2000} className="w-full" autoResize />
            </FormField>
          </section>

          {/* CONTACTO */}
          <section className="grid! gap-3">
            <h3 className="m-0 text-sm font-bold uppercase tracking-wide text-color-secondary">
              Contacto
            </h3>
            <FormField
              label="WhatsApp"
              htmlFor="whatsappNumber"
              helpText="Formato internacional sin “+” ni espacios. Ej: 573001234567. Este es el número al que escribirán tus clientes desde el botón de la landing."
            >
              <InputText id="whatsappNumber" name="whatsappNumber" defaultValue={v("whatsappNumber")} placeholder="573001234567" inputMode="numeric" className="w-full sm:w-80" />
            </FormField>
            <FormField label="Mensaje pre-escrito de WhatsApp" htmlFor="whatsappMessage" helpText="Lo que aparecerá escrito cuando el cliente abra el chat. Ej: “Hola, quiero más información sobre sus servicios”.">
              <InputText id="whatsappMessage" name="whatsappMessage" defaultValue={v("whatsappMessage")} maxLength={280} className="w-full" />
            </FormField>
            <div className="grid! gap-3 sm:grid-cols-2!">
              <FormField label="Correo de contacto" htmlFor="contactEmail">
                <InputText id="contactEmail" name="contactEmail" defaultValue={v("contactEmail")} type="email" className="w-full" />
              </FormField>
              <FormField label="Dirección" htmlFor="address">
                <InputText id="address" name="address" defaultValue={v("address")} maxLength={255} className="w-full" />
              </FormField>
            </div>
            <div className="grid! gap-3 sm:grid-cols-3!">
              <FormField label="Instagram (URL)" htmlFor="instagramUrl">
                <InputText id="instagramUrl" name="instagramUrl" defaultValue={v("instagramUrl")} placeholder="https://instagram.com/..." className="w-full" />
              </FormField>
              <FormField label="Facebook (URL)" htmlFor="facebookUrl">
                <InputText id="facebookUrl" name="facebookUrl" defaultValue={v("facebookUrl")} placeholder="https://facebook.com/..." className="w-full" />
              </FormField>
              <FormField label="TikTok (URL)" htmlFor="tiktokUrl">
                <InputText id="tiktokUrl" name="tiktokUrl" defaultValue={v("tiktokUrl")} placeholder="https://tiktok.com/@..." className="w-full" />
              </FormField>
            </div>
          </section>

          {/* VERSIÓN EN INGLÉS (toggle) */}
          <section className="grid! gap-3 rounded-2xl border border-border/70 bg-muted/20 p-4">
            <button
              type="button"
              onClick={() => setShowEn((s) => !s)}
              className="flex items-center gap-2 border-none bg-transparent p-0 text-left text-sm font-bold text-900"
            >
              <span className={`pi ${showEn ? "pi-chevron-down" : "pi-chevron-right"} text-xs`} />
              Versión en inglés (opcional)
            </button>
            <p className="m-0 text-xs text-color-secondary">
              Si tus clientes usan el botón de idioma 🇬🇧, verán estos textos. Si los dejas vacíos, se mostrará la versión en español.
            </p>
            {showEn && (
              <div className="grid! gap-3">
                <FormField label="Hero title (EN)" htmlFor="heroTitleEn">
                  <InputText id="heroTitleEn" name="heroTitleEn" defaultValue={v("heroTitleEn")} maxLength={120} className="w-full" />
                </FormField>
                <FormField label="Hero subtitle (EN)" htmlFor="heroSubtitleEn">
                  <InputText id="heroSubtitleEn" name="heroSubtitleEn" defaultValue={v("heroSubtitleEn")} maxLength={240} className="w-full" />
                </FormField>
                <FormField label="Mission (EN)" htmlFor="missionEn">
                  <InputTextarea id="missionEn" name="missionEn" defaultValue={v("missionEn")} rows={2} maxLength={2000} className="w-full" autoResize />
                </FormField>
                <FormField label="Vision (EN)" htmlFor="visionEn">
                  <InputTextarea id="visionEn" name="visionEn" defaultValue={v("visionEn")} rows={2} maxLength={2000} className="w-full" autoResize />
                </FormField>
                <FormField label="WhatsApp message (EN)" htmlFor="whatsappMessageEn">
                  <InputText id="whatsappMessageEn" name="whatsappMessageEn" defaultValue={v("whatsappMessageEn")} maxLength={280} className="w-full" />
                </FormField>
              </div>
            )}
          </section>

          {msg && (
            <p className={`m-0 text-sm ${msg.type === "ok" ? "text-green-600" : "text-red-600"}`}>
              {msg.text}
            </p>
          )}
          <div>
            <Button type="submit" label="Guardar configuración" icon="pi pi-check" loading={pending} disabled={pending} />
          </div>
        </div>
      </form>
    </Card>
  );
}
