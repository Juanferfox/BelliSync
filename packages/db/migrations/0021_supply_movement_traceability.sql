ALTER TABLE "supply_movements" ADD COLUMN "service_id" uuid;--> statement-breakpoint
ALTER TABLE "supply_movements" ADD COLUMN "client_id" uuid;--> statement-breakpoint
ALTER TABLE "supply_movements" ADD COLUMN "ref_type" varchar(50);--> statement-breakpoint
ALTER TABLE "supply_movements" ADD COLUMN "ref_id" uuid;--> statement-breakpoint
ALTER TABLE "supply_movements" ADD CONSTRAINT "supply_movements_service_id_services_id_fk" FOREIGN KEY ("service_id") REFERENCES "public"."services"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supply_movements" ADD CONSTRAINT "supply_movements_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE set null ON UPDATE no action;
