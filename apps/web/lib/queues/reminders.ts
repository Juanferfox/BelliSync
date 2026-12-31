/**
 * BullMQ producer for the "reminders" queue.
 * The worker that consumes these jobs lives in workers/jobs/src/.
 *
 * Module-level singletons are safe in Next.js Server Actions (Node.js runtime).
 * This file must only be imported from server-only modules ("use server").
 */
import "server-only";
import { Queue } from "bullmq";
import Redis from "ioredis";

let _connection: Redis | null = null;
let _queue: Queue | null = null;

function getConnection(): Redis {
  if (!_connection) {
    _connection = new Redis(process.env.REDIS_URL ?? "redis://localhost:6379", {
      maxRetriesPerRequest: null,
      lazyConnect: true,
    });
  }
  return _connection;
}

function getQueue(): Queue {
  if (!_queue) {
    _queue = new Queue("reminders", { connection: getConnection() });
  }
  return _queue;
}

/**
 * Enqueue the 24h and 2h reminder jobs for a booking.
 * Uses deterministic jobIds so moves can cancel + re-enqueue safely.
 * Jobs with a past delay (booking already passed) are silently skipped.
 */
export async function scheduleReminders(
  tenantId: string,
  bookingId: string,
  startAt: Date,
): Promise<void> {
  const queue = getQueue();
  const now = Date.now();
  const startMs = startAt.getTime();

  const delay24h = startMs - 24 * 3_600_000 - now;
  const delay2h = startMs - 2 * 3_600_000 - now;

  const jobs: Promise<unknown>[] = [];

  if (delay24h > 0) {
    jobs.push(
      queue.add(
        "reminder",
        { tenantId, bookingId, type: "24h" },
        { jobId: `${bookingId}-24h`, delay: delay24h },
      ),
    );
  }

  if (delay2h > 0) {
    jobs.push(
      queue.add(
        "reminder",
        { tenantId, bookingId, type: "2h" },
        { jobId: `${bookingId}-2h`, delay: delay2h },
      ),
    );
  }

  await Promise.all(jobs);
}

/**
 * Remove any pending reminder jobs for a booking (on cancel or reschedule).
 * Uses allSettled so it never throws even if jobs were already consumed.
 */
export async function cancelReminders(bookingId: string): Promise<void> {
  const queue = getQueue();
  await Promise.allSettled([
    queue.remove(`${bookingId}-24h`),
    queue.remove(`${bookingId}-2h`),
  ]);
}
