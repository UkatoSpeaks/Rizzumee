CREATE TABLE "feed_items" (
	"url" text PRIMARY KEY NOT NULL,
	"feed" text NOT NULL,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
