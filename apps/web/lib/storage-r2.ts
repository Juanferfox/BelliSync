import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/**
 * Cloudflare R2 — storage S3-compatible. Lo usamos como storage por defecto
 * para PDFs de formularios firmados y otros archivos del SaaS. El bucket vive
 * en la cuenta Cloudflare de VitalSync; los objetos están aislados por tenant
 * vía el prefijo de la key (`tenants/<tenantId>/...`).
 *
 * URLs públicas se generan con presigned URLs (expiración 1h por defecto), así
 * el bucket nunca queda abierto al mundo.
 */

let _client: S3Client | null = null;

function getClient(): S3Client {
  if (_client) return _client;
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error("R2 no está configurado (R2_ACCOUNT_ID/ACCESS_KEY/SECRET).");
  }
  _client = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  return _client;
}

function bucket(): string {
  return process.env.R2_BUCKET ?? "vitalsync-forms";
}

export function isR2Configured(): boolean {
  return !!(
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY
  );
}

/**
 * Sube un archivo al bucket. Devuelve la `key` (path interno) para guardarla
 * en BD. Para servirlo al usuario, llamar `getSignedDownloadUrl(key)`.
 */
export async function uploadToR2(params: {
  key: string;
  body: Buffer | Uint8Array;
  contentType: string;
}): Promise<{ key: string }> {
  await getClient().send(
    new PutObjectCommand({
      Bucket: bucket(),
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
    }),
  );
  return { key: params.key };
}

/** URL firmada temporal (1h por defecto). El cliente la usa para descargar. */
export async function getSignedDownloadUrl(
  key: string,
  expiresInSec = 3600,
): Promise<string> {
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
    { expiresIn: expiresInSec },
  );
}

/**
 * Descarga un objeto a memoria. Lo usamos para incrustar las fotos privadas
 * de una historia clínica dentro del PDF (no se puede usar una URL firmada:
 * el generador de PDF corre en el servidor y el archivo debe ir embebido).
 */
export async function downloadFromR2(key: string): Promise<Buffer> {
  const res = await getClient().send(
    new GetObjectCommand({ Bucket: bucket(), Key: key }),
  );
  const bytes = await res.Body?.transformToByteArray();
  if (!bytes) throw new Error(`R2: objeto vacío o inexistente (${key})`);
  return Buffer.from(bytes);
}

export async function deleteFromR2(key: string): Promise<void> {
  await getClient().send(
    new DeleteObjectCommand({ Bucket: bucket(), Key: key }),
  );
}

/** Path estandarizado para archivos por tenant. */
export function tenantKey(tenantId: string, ...parts: string[]): string {
  return ["tenants", tenantId, ...parts].join("/");
}

/* ────────────────────────────────────────────────────────────────────────────
 * Storage PÚBLICO (imágenes de landing). Bucket SEPARADO del de formularios:
 * los PDFs de consentimientos son privados (datos médicos) y NO deben quedar
 * públicos. Este bucket sí es público (dominio público de R2), servido por CDN.
 * ──────────────────────────────────────────────────────────────────────────── */

function publicBucket(): string {
  return process.env.R2_PUBLIC_BUCKET ?? "";
}

/** El storage público requiere bucket + dominio base público configurados. */
export function isR2PublicConfigured(): boolean {
  return isR2Configured() && !!process.env.R2_PUBLIC_BUCKET && !!process.env.R2_PUBLIC_BASE;
}

/**
 * Sube un objeto al bucket público y devuelve su URL pública estable
 * (`${R2_PUBLIC_BASE}/${key}`), cacheable por CDN. Úsalo solo para activos
 * no sensibles (imágenes de landing).
 */
export async function uploadPublicToR2(params: {
  key: string;
  body: Buffer | Uint8Array;
  contentType: string;
}): Promise<{ url: string }> {
  await getClient().send(
    new PutObjectCommand({
      Bucket: publicBucket(),
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
  const base = (process.env.R2_PUBLIC_BASE ?? "").replace(/\/$/, "");
  return { url: `${base}/${params.key}` };
}
