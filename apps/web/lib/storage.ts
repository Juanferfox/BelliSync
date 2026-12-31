import { Client } from "minio";

let _client: Client | null = null;

function getClient(): Client {
  if (!_client) {
    _client = new Client({
      endPoint: process.env.MINIO_ENDPOINT ?? "localhost",
      port: parseInt(process.env.MINIO_API_PORT ?? "9000"),
      useSSL: process.env.MINIO_USE_SSL === "true",
      accessKey: process.env.MINIO_ACCESS_KEY ?? "minioadmin",
      secretKey: process.env.MINIO_SECRET_KEY ?? "minioadmin",
    });
  }
  return _client;
}

const bucket = process.env.MINIO_BUCKET ?? "vitalsync-dev";

export async function uploadFile(
  key: string,
  buffer: Buffer,
  contentType: string,
): Promise<string> {
  const client = getClient();
  await client.putObject(bucket, key, buffer, buffer.length, { "Content-Type": contentType });
  const endpoint = process.env.MINIO_ENDPOINT ?? "localhost";
  const port = process.env.MINIO_API_PORT ?? "9000";
  const ssl = process.env.MINIO_USE_SSL === "true";
  const proto = ssl ? "https" : "http";
  return `${proto}://${endpoint}:${port}/${bucket}/${key}`;
}
