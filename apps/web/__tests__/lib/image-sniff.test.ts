import { describe, expect, it } from "vitest";
import { detectImageType } from "@/lib/image-sniff";

describe("detectImageType", () => {
  it("detecta PNG por magic bytes", () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(detectImageType(png)).toBe("png");
  });

  it("detecta JPEG por magic bytes", () => {
    const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    expect(detectImageType(jpeg)).toBe("jpeg");
  });

  it("detecta WEBP por magic bytes (RIFF....WEBP)", () => {
    const webp = Buffer.from("RIFF1234WEBP");
    expect(detectImageType(webp)).toBe("webp");
  });

  it("rechaza SVG incluso con contenido XML válido", () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(detectImageType(svg)).toBeNull();
  });

  it("rechaza HTML", () => {
    const html = Buffer.from("<!DOCTYPE html><html><script>alert(1)</script></html>");
    expect(detectImageType(html)).toBeNull();
  });

  it("rechaza buffers vacíos o truncados", () => {
    expect(detectImageType(new Uint8Array())).toBeNull();
    expect(detectImageType(Uint8Array.from([0x89, 0x50]))).toBeNull();
    expect(detectImageType(Buffer.from("RIFF1234AVI "))).toBeNull();
  });
});
