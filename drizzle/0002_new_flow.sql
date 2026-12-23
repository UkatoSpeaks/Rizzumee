CREATE TABLE "finder_lookups" (
	"id" serial PRIMARY KEY NOT NULL,
	"contact_id" integer NOT NULL,
	"provider" text NOT NULL,
	"result" text NOT NULL,
	"email" text,
	"verification" text,
	"detail" text,
	"cost_usd" double precision DEFAULT 0 NOT NULL,
	"credits" integer DEFAULT 0 NOT NULL,
	"run_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DROP INDEX "contacts_startup_unique";--> statement-breakpoint
ALTER TABLE "startups" ALTER COLUMN "domain" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "linkedin_url" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "source" text DEFAULT 'site' NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "is_founder" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "reveal_status" text DEFAULT 'hidden' NOT NULL;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "reveal_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "reveal_error" text;--> statement-breakpoint
ALTER TABLE "emails" ADD COLUMN "channel" text DEFAULT 'email' NOT NULL;--> statement-breakpoint
ALTER TABLE "emails" ADD COLUMN "to_address" text;--> statement-breakpoint
ALTER TABLE "emails" ADD COLUMN "replied_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "linkedin_template" text DEFAULT 'Hi {first_name}, {opening} I am looking for an AI or full-stack internship. Open to a short chat?' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "disabled_finders" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "last_feed_check_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "startups" ADD COLUMN "name_key" text;--> statement-breakpoint
UPDATE "startups" SET "name_key" = lower("name") || '#' || "id";--> statement-breakpoint
ALTER TABLE "startups" ALTER COLUMN "name_key" SET NOT NULL;--> statement-breakpoint
UPDATE "emails" SET "status" = 'draft' WHERE "status" IN ('approved', 'sending', 'needs_check');--> statement-breakpoint
ALTER TABLE "startups" ADD COLUMN "linkedin_url" text;--> statement-breakpoint
ALTER TABLE "startups" ADD COLUMN "amount_text" text;--> statement-breakpoint
ALTER TABLE "startups" ADD COLUMN "site_emails" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "startups" ADD COLUMN "researched_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "finder_lookups" ADD CONSTRAINT "finder_lookups_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contacts_startup_name_unique" ON "contacts" USING btree ("startup_id","name");--> statement-breakpoint
ALTER TABLE "startups" ADD CONSTRAINT "startups_name_key_unique" UNIQUE("name_key");