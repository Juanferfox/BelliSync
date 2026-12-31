import { Queue } from "bullmq";
import type Redis from "ioredis";

export function createRemindersQueue(connection: Redis): Queue {
  return new Queue("reminders", { connection });
}
