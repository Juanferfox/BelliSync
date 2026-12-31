import "dotenv/config";
import { Worker } from "bullmq";
import Redis from "ioredis";
import { createRemindersQueue } from "./queues/reminders";
import { sendReminderProcessor } from "./processors/send-reminder";

async function main() {
  const connection = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", {
    maxRetriesPerRequest: null,
  });

  const remindersQueue = createRemindersQueue(connection);

  const worker = new Worker("reminders", sendReminderProcessor, {
    connection,
    concurrency: 5,
  });

  worker.on("completed", (job) => {
    const { bookingId, type } = job.data as { bookingId: string; type: string };
    console.log(`[reminders] ✅ ${type} reminder sent — booking ${bookingId}`);
  });

  worker.on("failed", (job, err) => {
    const data = job?.data as { bookingId?: string; type?: string } | undefined;
    console.error(`[reminders] ❌ Job ${job?.id} (${data?.type} / booking ${data?.bookingId}) failed:`, err.message);
    console.error(err.stack);
  });

  worker.on("error", (err) => {
    console.error("[reminders] Worker error:", err.message);
  });

  connection.on("error", (err) => {
    console.error("[redis] Connection error:", err.message);
  });

  console.log("[jobs] BullMQ worker started. Processing reminders queue.");
  console.log(`[jobs] Redis: ${(process.env.REDIS_URL ?? "redis://localhost:6379").replace(/:([^:@]+)@/, ":***@")}`);
  console.log(`[jobs] DB:    ${(process.env.DATABASE_URL ?? "").replace(/:([^:@]+)@/, ":***@")}`);

  // Graceful shutdown
  process.on("SIGTERM", async () => {
    await worker.close();
    await connection.quit();
  });
}

main().catch(console.error);
