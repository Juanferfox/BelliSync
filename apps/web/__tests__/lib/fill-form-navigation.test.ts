import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { FillFormButton } from "@/app/(tenant)/clients/[id]/fill-form-button";

const f = vi.hoisted(() => ({
  start: vi.fn(),
  assign: vi.fn(),
  setState: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...await original<typeof import("react")>(),
  useState: (value: unknown) => [value, f.setState],
  useRef: (value: unknown) => ({ current: value }),
}));
vi.mock("@/lib/primereact", () => ({ Button: () => null, Dialog: () => null }));
vi.mock("@/app/(tenant)/clients/[id]/forms/actions", () => ({ startClinicalRecord: f.start }));

function pick(node: unknown): ReactElement<{ onClick: () => void }> | undefined {
  if (Array.isArray(node)) {
    for (const nested of node) {
      const match = pick(nested);
      if (match) return match;
    }
  }
  if (!node || typeof node !== "object" || !("props" in node)) return;
  const el = node as ReactElement<{ onClick: () => void; children: unknown }>;
  return el.type === "button" ? el : pick(el.props.children);
}

function pickTemplate() {
  return pick(FillFormButton({
    clientId: "demo",
    templates: [{ id: "template", name: "Consentimiento", description: null }],
    labels: { trigger: "Llenar", dialogTitle: "Plantillas", empty: "Vacío", cancel: "Cancelar", openError: "No se pudo abrir" },
  }))!.props.onClick;
}

describe("selección de formulario", () => {
  beforeEach(() => {
    f.start.mockReset();
    f.assign.mockReset();
    f.setState.mockReset();
    vi.stubGlobal("window", { location: { assign: f.assign } });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("navega al editor en el dominio actual y no crea dos registros con doble clic", async () => {
    let done!: (value: { success: true; formId: string }) => void;
    f.start.mockReturnValue(new Promise((resolve) => { done = resolve; }));
    const click = pickTemplate();
    click();
    click();
    expect(f.start).toHaveBeenCalledExactlyOnceWith("demo", "template");
    expect(f.assign).not.toHaveBeenCalled();
    done({ success: true, formId: "nuevo" });
    await vi.waitFor(() => expect(f.assign).toHaveBeenCalledExactlyOnceWith("/clients/demo/forms/nuevo"));
  });

  it("no redirige a login ni pierde el error si la acción es rechazada", async () => {
    f.start.mockResolvedValue({ error: "No tienes permiso" });
    pickTemplate()();
    await vi.waitFor(() => expect(f.setState).toHaveBeenCalledWith("No tienes permiso"));
    expect(f.assign).not.toHaveBeenCalled();
  });
});
