"use client";

import { useEffect, useState, useCallback } from "react";
import { Button, Card, Message } from "@/lib/primereact";
import { PageHeader, PageMain, PageContainer } from "@/components/prime/form-layout";

type InstanceStatus = {
  status: "close" | "connecting" | "open";
  hasQR: boolean;
  user: string | null;
};

export type WhatsAppLabels = Readonly<{
  title: string;
  subtitle: string;
  envMissing: string;
  statusConnected: string;
  statusWaiting: string;
  statusDisconnected: string;
  connectedTitle: string;
  connectedNumber: string;
  connectedDesc: string;
  disconnect: string;
  disconnecting: string;
  qrInstructions: string;
  qrRefresh: string;
  generatingQr: string;
  connectTitle: string;
  connectDesc: string;
  generateQr: string;
  starting: string;
  featConfTitle: string;
  featConfDesc: string;
  feat24Title: string;
  feat24Desc: string;
  feat2Title: string;
  feat2Desc: string;
}>;

// Llamadas al proxy server-side (/api/whatsapp/*): mismo origen (sin mixed
// content) y sin exponer la apikey. La instancia la resuelve el servidor.
async function fetchStatus(): Promise<InstanceStatus | "unconfigured" | null> {
  try {
    const res = await fetch("/api/whatsapp/status", { cache: "no-store" });
    if (res.status === 503) return "unconfigured";
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

async function fetchQR(): Promise<string | null> {
  try {
    const res = await fetch("/api/whatsapp/qr", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    return data.qr ?? null;
  } catch {
    return null;
  }
}

async function postAction(action: "connect" | "disconnect"): Promise<void> {
  await fetch(`/api/whatsapp/${action}`, { method: "POST" }).catch(() => null);
}

export function WhatsAppPanel({ labels }: Readonly<{ labels: WhatsAppLabels }>) {
  const [status, setStatus] = useState<InstanceStatus | null>(null);
  const [unconfigured, setUnconfigured] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);
  const [connecting, setConnecting] = useState(false);

  const refresh = useCallback(async () => {
    const s = await fetchStatus();
    if (s === "unconfigured") {
      setUnconfigured(true);
      return;
    }
    setStatus(s);
    setQr(s?.hasQR ? await fetchQR() : null);
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  // Auto-poll mientras no esté conectado
  useEffect(() => {
    if (unconfigured || status?.status === "open") return;
    const interval = setInterval(refresh, 3000);
    return () => clearInterval(interval);
  }, [unconfigured, status?.status, refresh]);

  const handleConnect = async () => {
    setConnecting(true);
    await postAction("connect");
    await refresh();
    setConnecting(false);
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    await postAction("disconnect");
    setStatus(null);
    setQr(null);
    setDisconnecting(false);
  };

  const isConnected = status?.status === "open";
  const isConnecting = status?.status === "connecting" || status?.hasQR;

  const statusTone = isConnected
    ? { dot: "bg-green-500", text: "text-green-600", bar: "bg-green-50 border-green-200" }
    : isConnecting
      ? { dot: "bg-yellow-500", text: "text-yellow-700", bar: "bg-yellow-50 border-yellow-200" }
      : { dot: "surface-400", text: "text-color-secondary", bar: "surface-100 surface-border" };

  return (
    <PageMain>
      <PageContainer>
        <PageHeader title={labels.title} subtitle={labels.subtitle} />

        <div className="mt-6 grid! gap-6">
          {loading ? (
            <Card>
              <div className="h-1rem w-10rem border-round surface-200 mb-4" />
              <div className="h-12rem w-full border-round surface-200" />
            </Card>
          ) : unconfigured ? (
            <Message severity="warn" text={labels.envMissing} className="w-full" />
          ) : (
            <>
              <Card className="overflow-hidden p-0">
                <div
                  className={`flex align-items-center gap-2 border-bottom-1 px-4 py-3 ${statusTone.bar}`}
                >
                  <span
                    className={`border-circle inline-block ${statusTone.dot}`}
                    style={{ width: 10, height: 10, flexShrink: 0 }}
                  />
                  <span className={`text-sm font-semibold ${statusTone.text}`}>
                    {isConnected
                      ? `${labels.statusConnected} — ${status?.user ?? ""}`
                      : isConnecting
                        ? labels.statusWaiting
                        : labels.statusDisconnected}
                  </span>
                </div>

                <div className="p-4">
                  {isConnected && (
                    <div className="py-4 text-center">
                      <span className="bg-green-50 inline-flex align-items-center justify-content-center border-circle mb-4 h-5rem w-5rem">
                        <i className="pi pi-whatsapp text-green-500 text-4xl" />
                      </span>
                      <h3 className="text-color m-0 mb-2 text-lg font-bold">
                        {labels.connectedTitle}
                      </h3>
                      <p className="text-color-secondary m-0 mb-2 text-sm">
                        {labels.connectedNumber}:{" "}
                        <span className="font-semibold">{status?.user?.split(":")[0] ?? "—"}</span>
                      </p>
                      <p className="text-color-secondary m-0 mb-5 text-xs">{labels.connectedDesc}</p>
                      <Button
                        severity="danger"
                        outlined
                        label={disconnecting ? labels.disconnecting : labels.disconnect}
                        icon="pi pi-sign-out"
                        disabled={disconnecting}
                        onClick={handleDisconnect}
                      />
                    </div>
                  )}

                  {!isConnected && isConnecting && qr && (
                    <div className="text-center">
                      <p className="text-color-secondary m-0 mb-4 text-sm">{labels.qrInstructions}</p>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={qr}
                        alt="QR WhatsApp"
                        className="border-round-xl mx-auto mb-4"
                        style={{ width: 240, height: 240, display: "block" }}
                      />
                      <p className="text-color-secondary m-0 text-xs">{labels.qrRefresh}</p>
                    </div>
                  )}

                  {!isConnected && isConnecting && !qr && (
                    <div className="py-4 text-center">
                      <i className="pi pi-spin pi-spinner text-primary mb-3 block text-4xl" />
                      <p className="text-color-secondary m-0 text-sm">{labels.generatingQr}</p>
                    </div>
                  )}

                  {!isConnected && !isConnecting && (
                    <div className="py-4 text-center">
                      <span className="surface-100 inline-flex align-items-center justify-content-center border-circle mb-4 h-5rem w-5rem">
                        <i className="pi pi-whatsapp text-color-secondary text-4xl" />
                      </span>
                      <h3 className="text-color m-0 mb-2 text-lg font-bold">{labels.connectTitle}</h3>
                      <p className="text-color-secondary m-0 mb-5 text-sm">{labels.connectDesc}</p>
                      <Button
                        label={connecting ? labels.starting : labels.generateQr}
                        icon="pi pi-qrcode"
                        disabled={connecting}
                        onClick={handleConnect}
                        className="w-full sm:w-auto"
                      />
                    </div>
                  )}
                </div>
              </Card>

              <div className="grid! grid-cols-1! gap-3 md:grid-cols-3!">
                {[
                  { icon: "pi-check-circle", title: labels.featConfTitle, desc: labels.featConfDesc },
                  { icon: "pi-bell", title: labels.feat24Title, desc: labels.feat24Desc },
                  { icon: "pi-clock", title: labels.feat2Title, desc: labels.feat2Desc },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="surface-ground border-round-xl surface-border h-full border-1 p-3"
                  >
                    <span className={`pi ${item.icon} text-primary mb-2 block`} />
                    <p className="text-color m-0 mb-1 text-sm font-semibold">{item.title}</p>
                    <p className="text-color-secondary m-0 text-xs">{item.desc}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </PageContainer>
    </PageMain>
  );
}
