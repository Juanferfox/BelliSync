"use client";

import { createContext, useContext, useRef, useEffect, type ReactNode } from "react";
import { Toast, type ToastMessage } from "@/lib/primereact";
import { PrimeReactProvider } from "@/lib/primereact";
import { configurePrimeReactEs } from "@/lib/primereact-locale";

const ToastCtx = createContext<{ show: (msg: ToastMessage) => void } | null>(null);

export function PrimeProvider({ children }: { children: ReactNode }) {
  const toastRef = useRef<Toast>(null);

  useEffect(() => {
    configurePrimeReactEs();
  }, []);

  return (
    <PrimeReactProvider value={{ ripple: true, inputStyle: "outlined" }}>
      <ToastCtx.Provider value={{ show: (m) => toastRef.current?.show(m) }}>
        <Toast ref={toastRef} position="top-right" />
        {children}
      </ToastCtx.Provider>
    </PrimeReactProvider>
  );
}

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error("useToast must be used inside <PrimeProvider>");
  return ctx;
}
