CREATE TYPE "cms"."guide_block_kind" AS ENUM('text', 'image', 'prompt', 'table');--> statement-breakpoint
CREATE TABLE "cms"."authors" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"bio" text,
	"avatar_media_id" integer,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "authors_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "cms"."guide_blocks" (
	"guide_id" integer NOT NULL,
	"position" integer NOT NULL,
	"kind" "cms"."guide_block_kind" NOT NULL,
	"body" text,
	"media_id" integer,
	"media2_id" integer,
	"caption" text,
	"caption2" text,
	"prompt_id" integer,
	CONSTRAINT "guide_blocks_guide_id_position_pk" PRIMARY KEY("guide_id","position")
);
--> statement-breakpoint
CREATE TABLE "cms"."guide_faqs" (
	"guide_id" integer NOT NULL,
	"position" integer NOT NULL,
	"question" text,
	"answer" text,
	CONSTRAINT "guide_faqs_guide_id_position_pk" PRIMARY KEY("guide_id","position")
);
--> statement-breakpoint
CREATE TABLE "cms"."guide_related" (
	"guide_id" integer NOT NULL,
	"position" integer NOT NULL,
	"related_guide_id" integer NOT NULL,
	CONSTRAINT "guide_related_guide_id_position_pk" PRIMARY KEY("guide_id","position")
);
--> statement-breakpoint
CREATE TABLE "cms"."guides" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"slug" text,
	"summary" text,
	"cover_media_id" integer,
	"author_id" integer,
	"tested_on" text,
	"seo_title" text,
	"seo_description" text,
	"status" "cms"."prompt_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "guides_slug_unique" UNIQUE("slug"),
	CONSTRAINT "guides_published_complete" CHECK ("cms"."guides"."status" <> 'published' OR ("cms"."guides"."slug" IS NOT NULL AND "cms"."guides"."published_at" IS NOT NULL AND "cms"."guides"."author_id" IS NOT NULL AND "cms"."guides"."cover_media_id" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "cms"."authors" ADD CONSTRAINT "authors_avatar_media_id_media_id_fk" FOREIGN KEY ("avatar_media_id") REFERENCES "cms"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."guide_blocks" ADD CONSTRAINT "guide_blocks_guide_id_guides_id_fk" FOREIGN KEY ("guide_id") REFERENCES "cms"."guides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."guide_blocks" ADD CONSTRAINT "guide_blocks_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "cms"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."guide_blocks" ADD CONSTRAINT "guide_blocks_media2_id_media_id_fk" FOREIGN KEY ("media2_id") REFERENCES "cms"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."guide_blocks" ADD CONSTRAINT "guide_blocks_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "cms"."prompts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."guide_faqs" ADD CONSTRAINT "guide_faqs_guide_id_guides_id_fk" FOREIGN KEY ("guide_id") REFERENCES "cms"."guides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."guide_related" ADD CONSTRAINT "guide_related_guide_id_guides_id_fk" FOREIGN KEY ("guide_id") REFERENCES "cms"."guides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."guide_related" ADD CONSTRAINT "guide_related_related_guide_id_guides_id_fk" FOREIGN KEY ("related_guide_id") REFERENCES "cms"."guides"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."guides" ADD CONSTRAINT "guides_cover_media_id_media_id_fk" FOREIGN KEY ("cover_media_id") REFERENCES "cms"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."guides" ADD CONSTRAINT "guides_author_id_authors_id_fk" FOREIGN KEY ("author_id") REFERENCES "cms"."authors"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "guide_blocks_prompt" ON "cms"."guide_blocks" USING btree ("prompt_id");--> statement-breakpoint
CREATE INDEX "guides_newest" ON "cms"."guides" USING btree ("status","published_at" DESC NULLS LAST,"id" DESC NULLS LAST);