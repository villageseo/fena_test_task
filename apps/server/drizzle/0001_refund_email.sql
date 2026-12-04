ALTER TABLE "confirmations" DROP CONSTRAINT "confirmations_order_id_unique";--> statement-breakpoint
ALTER TABLE "confirmations" ADD COLUMN "kind" text DEFAULT 'confirmation' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "confirmations_order_kind_idx" ON "confirmations" USING btree ("order_id","kind");