import { z } from "zod";

export const clientSchema = z.object({
  name: z.string().min(1).max(255),
  email: z.string().email().optional().nullable().or(z.literal("")),
  phone: z.string().max(50).optional().nullable().or(z.literal("")),
  dob: z.string().optional().nullable().or(z.literal("")),
  tags: z.array(z.string()).optional().default([]),
  notes: z.string().max(5000).optional().nullable(),
  documentId: z.string().max(50).optional().nullable().or(z.literal("")),
  address: z.string().max(500).optional().nullable().or(z.literal("")),
  city: z.string().max(100).optional().nullable().or(z.literal("")),
  neighborhood: z.string().max(100).optional().nullable().or(z.literal("")),
  department: z.string().max(100).optional().nullable().or(z.literal("")),
  country: z.string().max(5).optional().nullable().default("CO"),
});
