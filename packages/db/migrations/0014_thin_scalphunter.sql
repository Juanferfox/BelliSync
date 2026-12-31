ALTER TABLE "clients" ADD COLUMN "document_id" varchar(50);--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "city" varchar(100);--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "neighborhood" varchar(100);--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "department" varchar(100);--> statement-breakpoint
ALTER TABLE "clients" ADD COLUMN "country" varchar(5) DEFAULT 'CO';