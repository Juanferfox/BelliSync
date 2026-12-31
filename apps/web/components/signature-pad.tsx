"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/lib/primereact";

/**
 * Canvas para capturar firma con dedo (mobile) o mouse (desktop).
 * Devuelve dataURL PNG cuando el usuario confirma vía onChange.
 * Sin dependencias externas para mantener el bundle ligero.
 */
export function SignaturePad({
  value,
  onChange,
  labels,
}: {
  value: string | null;
  onChange: (dataUrl: string | null) => void;
  labels: { hint: string; clear: string };
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const hasStrokeRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(!value);

  // Ajusta el tamaño físico del canvas al ancho del contenedor manteniendo
  // resolución (devicePixelRatio) para que la firma no salga pixelada.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const resize = () => {
      const rect = canvas.parentElement!.getBoundingClientRect();
      const cssW = rect.width;
      const cssH = 180;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
      hasStrokeRef.current = false;
      setEmpty(true);
      onChange(null);
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#0f172a";
      }
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const ptFromEvent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastPtRef.current = ptFromEvent(e);
  };

  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext("2d");
    const last = lastPtRef.current;
    if (!ctx || !last) return;
    const p = ptFromEvent(e);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    hasStrokeRef.current = true;
    lastPtRef.current = p;
    if (empty) setEmpty(false);
  };

  const end = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPtRef.current = null;
    const canvas = canvasRef.current;
    if (canvas) onChange(hasStrokeRef.current ? canvas.toDataURL("image/png") : null);
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setEmpty(true);
    hasStrokeRef.current = false;
    onChange(null);
  };

  return (
    <div className="flex flex-column gap-2">
      <div
        className="rounded-2xl border-2 border-dashed bg-white"
        style={{ borderColor: "hsl(var(--primary))" }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
          className="block w-full touch-none"
          style={{ height: "180px", cursor: "crosshair" }}
        />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{labels.hint}</span>
        <Button
          type="button"
          text
          size="small"
          icon="pi pi-refresh"
          label={labels.clear}
          onClick={clear}
          disabled={empty && !value}
        />
      </div>
    </div>
  );
}
