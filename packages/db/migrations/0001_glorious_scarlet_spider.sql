ALTER TABLE "clients" ADD COLUMN "dob" date;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "first_visit_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "last_visit_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "lifetime_value_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "locations" ADD COLUMN "timezone" varchar(64);--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "location_id" uuid;--> statement-breakpoint
ALTER TABLE "staff" ADD COLUMN "commission_rate_default" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "staff_services" ADD COLUMN "custom_price_cents" integer;--> statement-breakpoint
ALTER TABLE "staff_services" ADD COLUMN "custom_duration_minutes" integer;--> statement-breakpoint
ALTER TABLE "staff" ADD CONSTRAINT "staff_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE set null ON UPDATE no action;