import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  jsonb,
  integer,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { tenants } from "./tenants";
import { clients } from "./clients";
import { bookings } from "./bookings";
import { users } from "./users";

export const formTemplates = pgTable("form_templates", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  schema: jsonb("schema").notNull(),
  appliesTo: varchar("applies_to", { length: 30 }).notNull().default("client"),
  /**
   * Marca las plantillas sembradas desde el catálogo interno
   * (`lib/clinical-templates.ts`). Permite re-sembrar/actualizar sin duplicar.
   * NULL = plantilla creada a mano por el tenant.
   */
  builtinKey: varchar("builtin_key", { length: 60 }),
  /** 1 = schema plano legacy; 2 = schema por secciones (historias clínicas). */
  schemaVersion: integer("schema_version").notNull().default(1),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const clientForms = pgTable("client_forms", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  templateId: uuid("template_id")
    .notNull()
    .references(() => formTemplates.id, { onDelete: "restrict" }),
  bookingId: uuid("booking_id").references(() => bookings.id, {
    onDelete: "set null",
  }),
  /**
   * Respuestas del formulario. En consentimientos v1 se dejaba vacío a
   * propósito (el contenido vivía solo en el PDF). Las historias clínicas (v2)
   * SÍ persisten aquí: son documentos vivos que se editan sesión a sesión
   * (control de medidas, sesiones, fotos antes/después). Protegido por RLS
   * de tenant, igual que el resto de datos del cliente.
   */
  data: jsonb("data").notNull().default({}),
  /** `{ pdf?: key, photos?: [{ key, caption, kind, uploadedAt }] }` — keys de R2 privado. */
  files: jsonb("files"),
  /** Título propio del registro (ej. "Historia clínica corporal — jul 2026"). */
  title: varchar("title", { length: 255 }),
  /** `draft` = editable; `signed` = firmado y cerrado. */
  status: varchar("status", { length: 20 }).notNull().default("draft"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  signatureUrl: text("signature_url"),
  createdBy: text("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedBy: text("updated_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

export const clientNotes = pgTable("client_notes", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenants.id, { onDelete: "cascade" }),
  clientId: uuid("client_id")
    .notNull()
    .references(() => clients.id, { onDelete: "cascade" }),
  body: text("body").notNull(),
  createdBy: text("created_by").references(() => users.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
