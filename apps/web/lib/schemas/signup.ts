import { z } from "zod";

export const signupSchema = z.object({
  slug: z
    .string()
    .min(3)
    .max(63)
    .regex(/^[a-z0-9-]+$/, "Only lowercase letters, numbers, and hyphens"),
  businessName: z.string().min(2).max(255),
  ownerEmail: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});
