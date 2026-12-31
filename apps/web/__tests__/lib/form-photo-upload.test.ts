import { beforeEach, describe, expect, it, vi } from "vitest";

const f = vi.hoisted(() => ({ upload: vi.fn(), role: "staff" }));
vi.mock("@/lib/require-membership", () => ({ requireMembership: async () => ({ tenantId: "tenant-a", role: f.role }) }));
vi.mock("@/lib/storage-r2", () => ({
  isR2Configured: () => true,
  tenantKey: (tenant: string, folder: string, name: string) => `tenants/${tenant}/${folder}/${name}`,
  uploadToR2: f.upload,
  getSignedDownloadUrl: vi.fn(),
}));

import { POST } from "@/app/api/forms/photo/route";

const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 0xff, 0xd9]);
function request(body: Buffer, type: string) {
  const form = new FormData();
  form.set("file", new File([body], "photo", { type }));
  return new Request("https://example.com/api/forms/photo", { method: "POST", body: form });
}

describe("fotos compatibles con PDF", () => {
  beforeEach(() => { f.upload.mockReset(); f.role = "staff"; });

  it("rechaza WebP antes de guardar en storage", async () => {
    const response = await POST(request(Buffer.from("RIFF0000WEBP"), "image/webp"));
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("JPG o PNG");
    expect(f.upload).not.toHaveBeenCalled();
  });

  it.each([
    ["image/png", jpeg], ["image/jpeg", png], ["image/png", Buffer.from("falso")],
  ])("rechaza MIME %s incompatible con bytes", async (type, body) => {
    expect((await POST(request(body, type))).status).toBe(400);
    expect(f.upload).not.toHaveBeenCalled();
  });

  it.each([
    ["image/png", png, ".png"], ["image/jpeg", jpeg, ".jpg"],
  ])("acepta %s y conserva sus bytes y tenant", async (type, body, ext) => {
    const response = await POST(request(body, type));
    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.key).toMatch(new RegExp(`^tenants/tenant-a/form-photos/.*\\${ext}$`));
    expect(f.upload).toHaveBeenCalledExactlyOnceWith({ key: json.key, body, contentType: type });
  });

  it("conserva el máximo de ocho MB", async () => {
    const response = await POST(request(Buffer.concat([png, Buffer.alloc(8 * 1024 * 1024)]), "image/png"));
    expect(response.status).toBe(400);
    expect(f.upload).not.toHaveBeenCalled();
  });
});
