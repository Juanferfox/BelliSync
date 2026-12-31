import { NextResponse } from "next/server";
import { requireMembership } from "@/lib/require-membership";
import {
  getSignedDownloadUrl,
  isR2Configured,
  tenantKey,
  uploadToR2,
} from "@/lib/storage-r2";

/**
 * Fotos de historias clínicas. Van al bucket PRIVADO de R2 (son datos de
 * salud) y solo se sirven vía URL firmada de corta duración.
 *
 *   POST  /api/forms/photo        multipart `file`  → { key }
 *   GET   /api/forms/photo?key=…  → 302 a la URL firmada
 *
 * El aislamiento entre tenants se apoya en el prefijo de la key
 * (`tenants/<tenantId>/…`), que se valida en ambos verbos.
 */

const ALLOWED = new Set(["image/png", "image/jpeg"]);
const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

export async function POST(req: Request): Promise<NextResponse> {
  const member = await requireMembership();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["owner", "admin", "staff", "reception"].includes(member.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Storage no configurado (faltan envs R2)." },
      { status: 503 },
    );
  }

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "No se recibió ninguna imagen." }, { status: 400 });
  }
  if (!ALLOWED.has(file.type)) {
    return NextResponse.json(
      { error: "Formato no soportado. Usa JPG o PNG para incluir la foto en el PDF." },
      { status: 400 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "La imagen supera el máximo de 8 MB." }, { status: 400 });
  }

  const body = Buffer.from(await file.arrayBuffer());
  const validBytes = file.type === "image/png"
    ? body.length >= 8 && body.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : body.length >= 3 && body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff;
  if (!validBytes) {
    return NextResponse.json({ error: "El contenido del archivo no corresponde a una imagen JPG o PNG válida." }, { status: 400 });
  }
  const ext = file.type === "image/png" ? "png" : "jpg";
  const key = tenantKey(member.tenantId, "form-photos", `${crypto.randomUUID()}.${ext}`);

  try {
    await uploadToR2({
      key,
      body,
      contentType: file.type,
    });
  } catch (err) {
    console.error("[forms] photo upload failed:", err);
    return NextResponse.json({ error: "No se pudo subir la imagen." }, { status: 502 });
  }

  return NextResponse.json({ key });
}

export async function GET(req: Request): Promise<NextResponse> {
  const member = await requireMembership();
  if (!member) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const key = new URL(req.url).searchParams.get("key");
  if (!key) return NextResponse.json({ error: "Falta la key." }, { status: 400 });

  // Exige prefijo del propio tenant + segmentos seguros sin '..' ni '//'.
  const escapedTenantId = member.tenantId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const validKeyRe = new RegExp(
    `^(?!.*\\.\\.)tenants/${escapedTenantId}/[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)*$`,
  );
  if (!validKeyRe.test(key)) {
    return NextResponse.json({ error: "Key inválida." }, { status: 400 });
  }

  const url = await getSignedDownloadUrl(key, 900);
  return NextResponse.redirect(url, 302);
}
