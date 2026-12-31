import crypto from "node:crypto";
import { db, otpCodes, tenants } from "@vitalsync/db";
import { eq, and, gt, lt, sql } from "drizzle-orm";
import { Resend } from "resend";
import { sendWhatsAppText } from "@vitalsync/notifications";
import { tenantDefaultCountry } from "@/lib/tenant-country";
import { getMcpRedis } from "@/lib/mcp/redis";

function generateOtp(): string {
  // crypto.randomInt is cryptographically secure (unlike Math.random)
  return String(crypto.randomInt(100000, 1000000));
}

function hashCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

const isPhone = (s: string) => /^\d{7,15}$/.test(s.replace(/[\s+\-()]/g, ""));
const normalizeIdentifier = (value: string) => value.includes("@")
  ? value.trim().toLowerCase()
  : value.replace(/\D/g, "");

// One script checks and records all dimensions atomically, including concurrent sends.
const RATE_LIMIT_SCRIPT = `
local now = tonumber(ARGV[1])
local member = ARGV[2]
for i, key in ipairs(KEYS) do
  redis.call('ZREMRANGEBYSCORE', key, '-inf', now - 3600000)
  if redis.call('ZCARD', key) >= tonumber(ARGV[i + 2]) then return 0 end
end
for _, key in ipairs(KEYS) do
  redis.call('ZADD', key, now, member)
  redis.call('EXPIRE', key, 3601)
end
return 1`;

export async function issueOtp(
  tenantId: string,
  identifier: string,
  tenantSlug?: string,
  ip?: string,
): Promise<{ success: true } | { error: string }> {
  identifier = normalizeIdentifier(identifier);
  const digest = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
  const keys = [`otp:rl:id:${digest(identifier)}`, `otp:rl:tenant:${digest(tenantId)}`];
  const limits = [3, 20];
  if (ip) {
    keys.push(`otp:rl:ip:${digest(ip)}`);
    limits.push(10);
  }
  try {
    const allowed = await getMcpRedis().eval(
      RATE_LIMIT_SCRIPT, keys.length, ...keys, Date.now(), crypto.randomUUID(), ...limits,
    );
    if (allowed !== 1) return { error: "Demasiados intentos. Espera 1 hora." };
  } catch (err) {
    console.warn("[otp] Redis no disponible; usando límite por base de datos:", err);
  const oneHourAgo = new Date(Date.now() - 3_600_000);
  const recentCount = await db
    .select({ count: sql<number>`count(*)` })
    .from(otpCodes)
    .where(
      and(
        eq(otpCodes.tenantId, tenantId),
        eq(otpCodes.identifier, identifier),
        gt(otpCodes.createdAt, oneHourAgo),
      ),
    )
    .then((r) => Number(r[0]?.count ?? 0));

  if (recentCount >= 3) {
    return { error: "Demasiados intentos. Espera 1 hora." };
  }
  }

  const code = generateOtp();
  const codeHash = hashCode(code);
  const expiresAt = new Date(Date.now() + 10 * 60_000);

  await db.delete(otpCodes).where(and(eq(otpCodes.tenantId, tenantId), eq(otpCodes.identifier, identifier)));
  await db.insert(otpCodes).values({ tenantId, identifier, codeHash, expiresAt });

  // Send via WhatsApp (phone) or email
  if (isPhone(identifier)) {
    const tRow = await db.query.tenants.findFirst({
      where: eq(tenants.id, tenantId),
      columns: { settings: true },
    });
    const country = tenantDefaultCountry(tRow?.settings as Record<string, unknown> | null);
    await sendWhatsAppText(
      tenantId,
      identifier,
      `🔐 Tu código de verificación BelliSync es: *${code}*\n\nVálido por 10 minutos. No lo compartas con nadie.`,
      "otp",
      undefined,
      tenantSlug,
      country,
    ).catch((err) => console.error("[otp] WhatsApp send failed:", err));
  } else {
    const resend = new Resend(process.env.RESEND_API_KEY ?? "re_test");
    const emailFrom = process.env.EMAIL_FROM ?? "BelliSync <noreply@soporte.neuratik.com.co>";
    await resend.emails.send({
      from: emailFrom,
      to: identifier,
      subject: "Tu código de verificación BelliSync",
      html: `<p>Tu código de verificación es: <strong>${code}</strong></p><p>Válido por 10 minutos.</p>`,
    }).catch((err) => console.error("[otp] Email send failed:", err));
  }

  return { success: true };
}

export async function verifyOtp(
  tenantId: string,
  identifier: string,
  code: string,
): Promise<boolean> {
  identifier = normalizeIdentifier(identifier);
  // Step 1: Find the OTP record by tenant+identifier (NOT by hash).
  // Searching by hash would skip attempt counting for wrong codes entirely.
  const [record] = await db
    .select()
    .from(otpCodes)
    .where(
      and(
        eq(otpCodes.tenantId, tenantId),
        eq(otpCodes.identifier, identifier),
        gt(otpCodes.expiresAt, new Date()),
      ),
    )
    .limit(1);

  if (!record) return false;

  const [attempt] = await db
    .update(otpCodes)
    .set({ attempts: sql`${otpCodes.attempts} + 1` })
    .where(and(eq(otpCodes.id, record.id), lt(otpCodes.attempts, 5)))
    .returning({ id: otpCodes.id, codeHash: otpCodes.codeHash });

  if (!attempt) return false;

  // Step 4: Verify the hash.
  if (attempt.codeHash !== hashCode(code)) return false;

  // Step 5: Delete on success — prevents replay attacks.
  const deleted = await db.delete(otpCodes).where(eq(otpCodes.id, record.id)).returning({ id: otpCodes.id });
  return deleted.length === 1;
}
