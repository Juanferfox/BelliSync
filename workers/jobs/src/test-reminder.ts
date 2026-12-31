/**
 * Script de prueba — encola un job de recordatorio con delay=0 para que
 * el worker lo procese de inmediato.
 *
 * Uso:
 *   TENANT_ID=xxx BOOKING_ID=yyy TYPE=24h npx tsx src/test-reminder.ts
 *
 * En otra terminal corre el worker:
 *   pnpm dev
 */
import "dotenv/config";
import Redis from "ioredis";
import { Queue } from "bullmq";

const tenantId = process.env.TENANT_ID;
const bookingId = process.env.BOOKING_ID;
const type = (process.env.TYPE ?? "24h") as "24h" | "2h";

if (!tenantId || !bookingId) {
  console.error("Uso: TENANT_ID=xxx BOOKING_ID=yyy TYPE=24h npx tsx src/test-reminder.ts");
  process.exit(1);
}

async function main() {
  const connection = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", {
    maxRetriesPerRequest: null,
  });

  const queue = new Queue("reminders", { connection });

  // jobId único para este test (evita colisión con jobs reales)
  const jobId = `test-${bookingId}-${type}-${Date.now()}`;

  const job = await queue.add(
    "reminder",
    { tenantId, bookingId, type },
    { jobId, delay: 0 },
  );

  console.log(`✅ Job encolado — id: ${job.id}`);
  console.log(`   tenantId:  ${tenantId}`);
  console.log(`   bookingId: ${bookingId}`);
  console.log(`   type:      ${type}`);
  console.log("\nAhora el worker lo procesará. Revisa la otra terminal.");

  await queue.close();
  await connection.quit();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
