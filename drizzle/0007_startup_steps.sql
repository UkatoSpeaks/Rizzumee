ALTER TABLE "startups" ADD COLUMN "chosen_contact_id" integer;--> statement-breakpoint
ALTER TABLE "startups" ADD COLUMN "pitch_role" text;--> statement-breakpoint
ALTER TABLE "startups" ADD COLUMN "useful_point" jsonb;