CREATE TABLE "kb_builds" (
	"hash" text PRIMARY KEY NOT NULL,
	"schema_version" integer NOT NULL,
	"counts" jsonb NOT NULL,
	"built_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kb_items" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"level" text,
	"label" text NOT NULL,
	"data" jsonb NOT NULL,
	"tags" jsonb NOT NULL,
	"source_key" text NOT NULL,
	"extra_sources" jsonb NOT NULL,
	"layer" text NOT NULL,
	"review_status" text NOT NULL,
	"version" integer NOT NULL,
	"content_hash" text NOT NULL,
	CONSTRAINT "kb_items_review_status_check" CHECK ("kb_items"."review_status" in ('author', 'automated_review', 'unreviewed', 'teacher_reviewed')),
	CONSTRAINT "kb_items_synthetic_unreviewed_check" CHECK ("kb_items"."layer" <> 'synthetic' or "kb_items"."review_status" = 'unreviewed')
);
--> statement-breakpoint
CREATE TABLE "kb_links" (
	"from_id" text NOT NULL,
	"rel" text NOT NULL,
	"to_id" text NOT NULL,
	CONSTRAINT "kb_links_from_id_rel_to_id_pk" PRIMARY KEY("from_id","rel","to_id")
);
--> statement-breakpoint
CREATE TABLE "kb_sources" (
	"key" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"origin" text NOT NULL,
	"licence" text NOT NULL,
	"layer" text NOT NULL,
	"version" integer NOT NULL,
	"description" text NOT NULL,
	CONSTRAINT "kb_sources_layer_check" CHECK ("kb_sources"."layer" in ('curated', 'synthetic'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "kb_sources_key_layer_idx" ON "kb_sources" USING btree ("key","layer");--> statement-breakpoint
ALTER TABLE "kb_items" ADD CONSTRAINT "kb_items_source_layer_fk" FOREIGN KEY ("source_key","layer") REFERENCES "public"."kb_sources"("key","layer") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_links" ADD CONSTRAINT "kb_links_from_id_kb_items_id_fk" FOREIGN KEY ("from_id") REFERENCES "public"."kb_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kb_links" ADD CONSTRAINT "kb_links_to_id_kb_items_id_fk" FOREIGN KEY ("to_id") REFERENCES "public"."kb_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "kb_items_kind_key_idx" ON "kb_items" USING btree ("kind","key");--> statement-breakpoint
CREATE INDEX "kb_items_kind_level_idx" ON "kb_items" USING btree ("kind","level");--> statement-breakpoint
CREATE INDEX "kb_items_tags_idx" ON "kb_items" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "kb_items_word_lemma_idx" ON "kb_items" USING btree (("data"->>'lemma'));--> statement-breakpoint
CREATE INDEX "kb_links_to_idx" ON "kb_links" USING btree ("to_id","rel");
