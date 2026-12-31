"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Card } from "@/lib/primereact";
import { InputText } from "@/lib/primereact";
import { Button } from "@/lib/primereact";
import { Message } from "@/lib/primereact";
import { ProgressSpinner } from "@/lib/primereact";
import { sendOtp, confirmBooking } from "./actions";

export default function ConfirmPage() {
  return (
    <Suspense>
      <ConfirmPageContent />
    </Suspense>
  );
}

function ConfirmPageContent() {
  const sp = useSearchParams();
  const serviceId = sp.get("service") ?? "";
  const staffId = sp.get("staff") ?? "";
  const slot = sp.get("slot") ?? "";
  const locationId = sp.get("locationId") ?? "";
  const tenantId = sp.get("tenantId") ?? "";

  const [step, setStep] = useState<"form" | "otp" | "confirming" | "done">("form");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [message, setMessage] = useState("");
  const [bookingId, setBookingId] = useState("");

  const handleSendOtp = async () => {
    if (!clientPhone && !clientEmail) {
      setMessage("Ingresa email o teléfono");
      return;
    }
    const identifier = clientPhone || clientEmail;
    const result = await sendOtp(tenantId, identifier);
    if ("error" in result) {
      setMessage(result.error);
    } else {
      setMessage("");
      setStep("otp");
    }
  };

  const handleConfirm = async () => {
    setStep("confirming");
    const fd = new FormData();
    fd.set("tenantId", tenantId);
    fd.set("serviceId", serviceId);
    fd.set("staffId", staffId);
    fd.set("locationId", locationId);
    fd.set("startAt", slot);
    fd.set("clientName", clientName);
    fd.set("clientEmail", clientEmail);
    fd.set("clientPhone", clientPhone);
    fd.set("otpCode", otpCode);

    const result = await confirmBooking(fd);
    if (result && "error" in result) {
      setMessage(result.error as string);
      setStep("otp");
    } else if (result && "success" in result) {
      setBookingId(result.bookingId as string);
      setStep("done");
    }
  };

  if (step === "done") {
    return (
      <main className="flex min-h-80vh align-items-center justify-content-center surface-100 p-3">
        <Message severity="success" text="¡Reserva confirmada!" className="w-full max-w-25rem" />
      </main>
    );
  }

  return (
    <main className="flex min-h-80vh align-items-center justify-content-center surface-100 p-3">
      <Card title="Confirmar reserva" pt={{ root: { className: "w-full max-w-25rem" } }}>
        <p className="text-color-secondary mb-3">
          {new Date(slot).toLocaleDateString("es-CO", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}
          {" — "}
          {new Date(slot).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })}
        </p>

        {step === "form" && (
          <div className="flex flex-column gap-3">
            <div className="field"><label className="block mb-2">Nombre</label><InputText value={clientName} onChange={(e) => setClientName(e.target.value)} required className="w-full" /></div>
            <div className="field"><label className="block mb-2">Email</label><InputText type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} className="w-full" /></div>
            <div className="field"><label className="block mb-2">Teléfono</label><InputText value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} className="w-full" /></div>
            {message && <Message severity="warn" text={message} />}
            <Button label="Enviar código" onClick={handleSendOtp} className="w-full" />
          </div>
        )}

        {step === "otp" && (
          <div className="flex flex-column gap-3">
            <p className="text-sm text-color-secondary">Ingresa el código enviado a {clientPhone || clientEmail}</p>
            <InputText value={otpCode} onChange={(e) => setOtpCode(e.target.value)} maxLength={6} className="w-full text-center text-lg" />
            {message && <Message severity="warn" text={message} />}
            <Button label="Confirmar" onClick={handleConfirm} className="w-full" />
          </div>
        )}

        {step === "confirming" && (
          <div className="flex align-items-center justify-content-center gap-2">
            <ProgressSpinner style={{ width: "2rem", height: "2rem" }} />
            <span className="text-color-secondary">Procesando...</span>
          </div>
        )}
      </Card>
    </main>
  );
}
