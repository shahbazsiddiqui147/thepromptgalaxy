CREATE SCHEMA IF NOT EXISTS "cms";
--> statement-breakpoint
CREATE TYPE "cms"."content_rating" AS ENUM('general', 'teen', 'mature');--> statement-breakpoint
CREATE TYPE "cms"."message_state" AS ENUM('new', 'read', 'spam');--> statement-breakpoint
CREATE TYPE "cms"."prompt_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TYPE "cms"."submission_state" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "cms"."tool_fit" AS ENUM('great', 'good');--> statement-breakpoint
CREATE TABLE "cms"."ad_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"leaderboard_code" text,
	"in_content_code" text,
	"sidebar_code" text,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ad_settings_single_row" CHECK ("cms"."ad_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "cms"."categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"color_hex" text,
	"sort_order" double precision,
	"icon_media_id" integer,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "categories_name_unique" UNIQUE("name"),
	CONSTRAINT "categories_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "cms"."contact_messages" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"reason" text,
	"message" text NOT NULL,
	"state" "cms"."message_state" DEFAULT 'new' NOT NULL,
	"ip_hash" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms"."content_types" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"uses_steps" boolean DEFAULT false NOT NULL,
	"sort_order" double precision,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "content_types_name_unique" UNIQUE("name"),
	CONSTRAINT "content_types_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "cms"."customer_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"customer_id" integer NOT NULL,
	"expires_at" timestamp (3) with time zone NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms"."customers" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms"."media" (
	"id" serial PRIMARY KEY NOT NULL,
	"filename" text NOT NULL,
	"alt" text NOT NULL,
	"mime_type" text,
	"filesize" integer,
	"width" integer,
	"height" integer,
	"thumb_filename" text,
	"thumb_filesize" integer,
	"thumb_width" integer,
	"thumb_height" integer,
	"card_filename" text,
	"card_filesize" integer,
	"card_width" integer,
	"card_height" integer,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_filename_unique" UNIQUE("filename")
);
--> statement-breakpoint
CREATE TABLE "cms"."prompt_examples" (
	"prompt_id" integer NOT NULL,
	"position" integer NOT NULL,
	"media_id" integer,
	"note" text,
	CONSTRAINT "prompt_examples_prompt_id_position_pk" PRIMARY KEY("prompt_id","position")
);
--> statement-breakpoint
CREATE TABLE "cms"."prompt_faqs" (
	"prompt_id" integer NOT NULL,
	"position" integer NOT NULL,
	"question" text,
	"answer" text,
	CONSTRAINT "prompt_faqs_prompt_id_position_pk" PRIMARY KEY("prompt_id","position")
);
--> statement-breakpoint
CREATE TABLE "cms"."prompt_related" (
	"prompt_id" integer NOT NULL,
	"position" integer NOT NULL,
	"related_prompt_id" integer NOT NULL,
	CONSTRAINT "prompt_related_prompt_id_position_pk" PRIMARY KEY("prompt_id","position")
);
--> statement-breakpoint
CREATE TABLE "cms"."prompt_steps" (
	"prompt_id" integer NOT NULL,
	"position" integer NOT NULL,
	"label" text,
	"note" text,
	"prompt_text" text,
	"example_media_id" integer,
	CONSTRAINT "prompt_steps_prompt_id_position_pk" PRIMARY KEY("prompt_id","position")
);
--> statement-breakpoint
CREATE TABLE "cms"."prompt_submissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"prompt_text" text NOT NULL,
	"is_chain" boolean DEFAULT false NOT NULL,
	"category_id" integer,
	"tool_id" integer,
	"style_id" integer,
	"email" text,
	"state" "cms"."submission_state" DEFAULT 'pending' NOT NULL,
	"prompt_id" integer,
	"ip_hash" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms"."prompt_tools" (
	"prompt_id" integer NOT NULL,
	"position" integer NOT NULL,
	"tool_id" integer NOT NULL,
	"fit" "cms"."tool_fit" DEFAULT 'good' NOT NULL,
	CONSTRAINT "prompt_tools_prompt_id_position_pk" PRIMARY KEY("prompt_id","position")
);
--> statement-breakpoint
CREATE TABLE "cms"."prompts" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"slug" text,
	"blurb" text,
	"category_id" integer,
	"style_id" integer,
	"content_type_id" integer,
	"cover_media_id" integer,
	"reference_required" boolean DEFAULT false NOT NULL,
	"reference_note" text,
	"reference_media_id" integer,
	"prompt_text" text,
	"quick_answer" text,
	"article_heading" text,
	"article_html" text,
	"seo_title" text,
	"seo_description" text,
	"content_rating" "cms"."content_rating" DEFAULT 'general' NOT NULL,
	"status" "cms"."prompt_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp (3) with time zone,
	"verified_by" integer,
	"last_verified" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "prompts_slug_unique" UNIQUE("slug"),
	CONSTRAINT "prompts_published_complete" CHECK ("cms"."prompts"."status" <> 'published' OR ("cms"."prompts"."slug" IS NOT NULL AND "cms"."prompts"."published_at" IS NOT NULL AND "cms"."prompts"."category_id" IS NOT NULL AND "cms"."prompts"."style_id" IS NOT NULL AND "cms"."prompts"."content_type_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "cms"."saved_prompts" (
	"customer_id" integer NOT NULL,
	"prompt_id" integer NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "saved_prompts_customer_id_prompt_id_pk" PRIMARY KEY("customer_id","prompt_id")
);
--> statement-breakpoint
CREATE TABLE "cms"."site_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"logo_media_id" integer,
	"favicon_media_id" integer,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "site_settings_single_row" CHECK ("cms"."site_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "cms"."styles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"color_hex" text,
	"sort_order" double precision,
	"word_guide" jsonb DEFAULT '{"helps":[],"hurts":[]}'::jsonb NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "styles_name_unique" UNIQUE("name"),
	CONSTRAINT "styles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "cms"."submission_images" (
	"id" serial PRIMARY KEY NOT NULL,
	"submission_id" integer NOT NULL,
	"data" "bytea" NOT NULL,
	"mime_type" text NOT NULL,
	"width" integer,
	"height" integer,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "submission_images_size" CHECK (octet_length("cms"."submission_images"."data") <= 5242880),
	CONSTRAINT "submission_images_mime" CHECK ("cms"."submission_images"."mime_type" IN ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "cms"."tools" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"vendor" text,
	"sort_order" double precision,
	"supports_reference_image" boolean DEFAULT true NOT NULL,
	"supports_chains" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tools_name_unique" UNIQUE("name"),
	CONSTRAINT "tools_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "cms"."user_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"expires_at" timestamp (3) with time zone NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cms"."users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" text,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cms"."categories" ADD CONSTRAINT "categories_icon_media_id_media_id_fk" FOREIGN KEY ("icon_media_id") REFERENCES "cms"."media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."customer_sessions" ADD CONSTRAINT "customer_sessions_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "cms"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_examples" ADD CONSTRAINT "prompt_examples_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "cms"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_examples" ADD CONSTRAINT "prompt_examples_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "cms"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_faqs" ADD CONSTRAINT "prompt_faqs_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "cms"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_related" ADD CONSTRAINT "prompt_related_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "cms"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_related" ADD CONSTRAINT "prompt_related_related_prompt_id_prompts_id_fk" FOREIGN KEY ("related_prompt_id") REFERENCES "cms"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_steps" ADD CONSTRAINT "prompt_steps_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "cms"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_steps" ADD CONSTRAINT "prompt_steps_example_media_id_media_id_fk" FOREIGN KEY ("example_media_id") REFERENCES "cms"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_submissions" ADD CONSTRAINT "prompt_submissions_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "cms"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_submissions" ADD CONSTRAINT "prompt_submissions_tool_id_tools_id_fk" FOREIGN KEY ("tool_id") REFERENCES "cms"."tools"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_submissions" ADD CONSTRAINT "prompt_submissions_style_id_styles_id_fk" FOREIGN KEY ("style_id") REFERENCES "cms"."styles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_submissions" ADD CONSTRAINT "prompt_submissions_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "cms"."prompts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_tools" ADD CONSTRAINT "prompt_tools_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "cms"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompt_tools" ADD CONSTRAINT "prompt_tools_tool_id_tools_id_fk" FOREIGN KEY ("tool_id") REFERENCES "cms"."tools"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompts" ADD CONSTRAINT "prompts_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "cms"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompts" ADD CONSTRAINT "prompts_style_id_styles_id_fk" FOREIGN KEY ("style_id") REFERENCES "cms"."styles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompts" ADD CONSTRAINT "prompts_content_type_id_content_types_id_fk" FOREIGN KEY ("content_type_id") REFERENCES "cms"."content_types"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompts" ADD CONSTRAINT "prompts_cover_media_id_media_id_fk" FOREIGN KEY ("cover_media_id") REFERENCES "cms"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompts" ADD CONSTRAINT "prompts_reference_media_id_media_id_fk" FOREIGN KEY ("reference_media_id") REFERENCES "cms"."media"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."prompts" ADD CONSTRAINT "prompts_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "cms"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."saved_prompts" ADD CONSTRAINT "saved_prompts_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "cms"."customers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."saved_prompts" ADD CONSTRAINT "saved_prompts_prompt_id_prompts_id_fk" FOREIGN KEY ("prompt_id") REFERENCES "cms"."prompts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD CONSTRAINT "site_settings_logo_media_id_media_id_fk" FOREIGN KEY ("logo_media_id") REFERENCES "cms"."media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."site_settings" ADD CONSTRAINT "site_settings_favicon_media_id_media_id_fk" FOREIGN KEY ("favicon_media_id") REFERENCES "cms"."media"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."submission_images" ADD CONSTRAINT "submission_images_submission_id_prompt_submissions_id_fk" FOREIGN KEY ("submission_id") REFERENCES "cms"."prompt_submissions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cms"."user_sessions" ADD CONSTRAINT "user_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "cms"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contact_messages_ip" ON "cms"."contact_messages" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE INDEX "contact_messages_inbox" ON "cms"."contact_messages" USING btree ("state","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "customers_email_lower" ON "cms"."customers" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "prompt_submissions_ip" ON "cms"."prompt_submissions" USING btree ("ip_hash","created_at");--> statement-breakpoint
CREATE INDEX "prompt_submissions_inbox" ON "cms"."prompt_submissions" USING btree ("state","created_at");--> statement-breakpoint
CREATE INDEX "prompt_tools_tool" ON "cms"."prompt_tools" USING btree ("tool_id");--> statement-breakpoint
CREATE INDEX "prompts_newest" ON "cms"."prompts" USING btree ("status","published_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "prompts_category" ON "cms"."prompts" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "prompts_style" ON "cms"."prompts" USING btree ("style_id");--> statement-breakpoint
CREATE INDEX "saved_prompts_prompt" ON "cms"."saved_prompts" USING btree ("prompt_id");--> statement-breakpoint
CREATE INDEX "submission_images_submission" ON "cms"."submission_images" USING btree ("submission_id");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_lower" ON "cms"."users" USING btree (lower("email"));