export type SniffedImageType = "png" | "jpeg" | "webp";

/**
 * Detecta el tipo real de una imagen a partir de sus magic bytes (sin confiar
 * en `file.type` ni en la extensión). Rechaza SVG, HTML y cualquier otro formato.
 */
export function detectImageType(buf: Uint8Array): SniffedImageType | null {
  // PNG: 89 50 4E 47
  if (
    buf.length >= 4 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return "png";
  }

  // JPEG: FF D8 FF
  if (
    buf.length >= 3 &&
    buf[0] === 0xff &&
    buf[1] === 0xd8 &&
    buf[2] === 0xff
  ) {
    return "jpeg";
  }

  // WEBP: RIFF....WEBP
  if (
    buf.length >= 12 &&
    buf[0] === 0x52 && // R
    buf[1] === 0x49 && // I
    buf[2] === 0x46 && // F
    buf[3] === 0x46 && // F
    buf[8] === 0x57 && // W
    buf[9] === 0x45 && // E
    buf[10] === 0x42 && // B
    buf[11] === 0x50 // P
  ) {
    return "webp";
  }

  return null;
}

export function imageContentType(type: SniffedImageType): string {
  return `image/${type}`;
}

export function imageExtension(type: SniffedImageType): string {
  return type === "jpeg" ? "jpg" : type;
}
