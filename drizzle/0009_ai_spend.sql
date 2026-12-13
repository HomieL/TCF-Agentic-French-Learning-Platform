CREATE TABLE "ai_spend" (
	"day" text NOT NULL,
	"scope" text NOT NULL,
	"spent_micros" bigint DEFAULT 0 NOT NULL,
	"reserved_micros" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_spend_day_scope_pk" PRIMARY KEY("day","scope")
);
--> statement-breakpoint
CREATE TABLE "ai_spend_reservations" (
	"id" text PRIMARY KEY NOT NULL,
	"day" text NOT NULL,
	"user_id" text NOT NULL,
	"amount_micros" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "ai_spend_reservations_open_idx" ON "ai_spend_reservations" USING btree ("settled_at","created_at");--> statement-breakpoint
CREATE INDEX "ai_spend_reservations_user_idx" ON "ai_spend_reservations" USING btree ("user_id");