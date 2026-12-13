import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_prompts_tools_fit" AS ENUM('great', 'good');
  CREATE TYPE "public"."enum_prompts_status" AS ENUM('draft', 'published');
  CREATE TYPE "public"."enum__prompts_v_version_tools_fit" AS ENUM('great', 'good');
  CREATE TYPE "public"."enum__prompts_v_version_status" AS ENUM('draft', 'published');
  CREATE TABLE "users_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "users" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
  CREATE TABLE "media" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"alt" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"url" varchar,
  	"thumbnail_u_r_l" varchar,
  	"filename" varchar,
  	"mime_type" varchar,
  	"filesize" numeric,
  	"width" numeric,
  	"height" numeric,
  	"focal_x" numeric,
  	"focal_y" numeric,
  	"sizes_thumbnail_url" varchar,
  	"sizes_thumbnail_width" numeric,
  	"sizes_thumbnail_height" numeric,
  	"sizes_thumbnail_mime_type" varchar,
  	"sizes_thumbnail_filesize" numeric,
  	"sizes_thumbnail_filename" varchar,
  	"sizes_card_url" varchar,
  	"sizes_card_width" numeric,
  	"sizes_card_height" numeric,
  	"sizes_card_mime_type" varchar,
  	"sizes_card_filesize" numeric,
  	"sizes_card_filename" varchar
  );
  
  CREATE TABLE "subjects" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar,
  	"description" varchar,
  	"color_hex" varchar,
  	"sort_order" numeric DEFAULT 0,
  	"icon_id" integer,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "art_styles_word_choice_guide_helps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"word" varchar
  );
  
  CREATE TABLE "art_styles_word_choice_guide_hurts" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"word" varchar
  );
  
  CREATE TABLE "art_styles" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar,
  	"color_hex" varchar,
  	"sort_order" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "tools" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar,
  	"vendor" varchar,
  	"sort_order" numeric DEFAULT 0,
  	"supports_reference_image" boolean DEFAULT true,
  	"supports_chains" boolean DEFAULT false,
  	"active" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "content_types" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar,
  	"uses_steps" boolean DEFAULT false,
  	"sort_order" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "prompts_tools" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"tool_id" integer,
  	"fit" "enum_prompts_tools_fit" DEFAULT 'good'
  );
  
  CREATE TABLE "prompts_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"note" varchar,
  	"prompt_text" varchar,
  	"example_result_id" integer
  );
  
  CREATE TABLE "prompts_example_results" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"note" varchar
  );
  
  CREATE TABLE "prompts_faqs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar,
  	"answer" varchar
  );
  
  CREATE TABLE "prompts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar,
  	"slug" varchar,
  	"blurb" varchar,
  	"subject_id" integer,
  	"art_style_id" integer,
  	"content_type_id" integer,
  	"content_type_uses_steps" boolean DEFAULT false,
  	"cover_image_id" integer,
  	"reference_required" boolean DEFAULT false,
  	"reference_note" varchar,
  	"prompt_text" varchar,
  	"quick_answer" varchar,
  	"article_heading" varchar,
  	"article_body" jsonb,
  	"seo_meta_title" varchar,
  	"seo_meta_description" varchar,
  	"verification_verified_by_id" integer,
  	"verification_last_verified" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"_status" "enum_prompts_status" DEFAULT 'draft'
  );
  
  CREATE TABLE "prompts_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"prompts_id" integer
  );
  
  CREATE TABLE "_prompts_v_version_tools" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"tool_id" integer,
  	"fit" "enum__prompts_v_version_tools_fit" DEFAULT 'good',
  	"_uuid" varchar
  );
  
  CREATE TABLE "_prompts_v_version_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"note" varchar,
  	"prompt_text" varchar,
  	"example_result_id" integer,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_prompts_v_version_example_results" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"note" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_prompts_v_version_faqs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"question" varchar,
  	"answer" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_prompts_v" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"parent_id" integer,
  	"version_title" varchar,
  	"version_slug" varchar,
  	"version_blurb" varchar,
  	"version_subject_id" integer,
  	"version_art_style_id" integer,
  	"version_content_type_id" integer,
  	"version_content_type_uses_steps" boolean DEFAULT false,
  	"version_cover_image_id" integer,
  	"version_reference_required" boolean DEFAULT false,
  	"version_reference_note" varchar,
  	"version_prompt_text" varchar,
  	"version_quick_answer" varchar,
  	"version_article_heading" varchar,
  	"version_article_body" jsonb,
  	"version_seo_meta_title" varchar,
  	"version_seo_meta_description" varchar,
  	"version_verification_verified_by_id" integer,
  	"version_verification_last_verified" timestamp(3) with time zone,
  	"version_updated_at" timestamp(3) with time zone,
  	"version_created_at" timestamp(3) with time zone,
  	"version__status" "enum__prompts_v_version_status" DEFAULT 'draft',
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"latest" boolean
  );
  
  CREATE TABLE "_prompts_v_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"prompts_id" integer
  );
  
  CREATE TABLE "customers_sessions" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"created_at" timestamp(3) with time zone,
  	"expires_at" timestamp(3) with time zone NOT NULL
  );
  
  CREATE TABLE "customers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"email" varchar NOT NULL,
  	"reset_password_token" varchar,
  	"reset_password_expiration" timestamp(3) with time zone,
  	"salt" varchar,
  	"hash" varchar,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone
  );
  
  CREATE TABLE "customers_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"prompts_id" integer
  );
  
  CREATE TABLE "payload_kv" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar NOT NULL,
  	"data" jsonb NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"global_slug" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_locked_documents_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer,
  	"media_id" integer,
  	"subjects_id" integer,
  	"art_styles_id" integer,
  	"tools_id" integer,
  	"content_types_id" integer,
  	"prompts_id" integer,
  	"customers_id" integer
  );
  
  CREATE TABLE "payload_preferences" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"key" varchar,
  	"value" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload_preferences_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"users_id" integer,
  	"customers_id" integer
  );
  
  CREATE TABLE "payload_migrations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar,
  	"batch" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "ad_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"enabled" boolean DEFAULT false,
  	"leaderboard_code" varchar,
  	"in_content_code" varchar,
  	"sidebar_code" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  CREATE TABLE "site_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"logo_id" integer,
  	"favicon_id" integer,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "users_sessions" ADD CONSTRAINT "users_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "subjects" ADD CONSTRAINT "subjects_icon_id_media_id_fk" FOREIGN KEY ("icon_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "art_styles_word_choice_guide_helps" ADD CONSTRAINT "art_styles_word_choice_guide_helps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."art_styles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "art_styles_word_choice_guide_hurts" ADD CONSTRAINT "art_styles_word_choice_guide_hurts_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."art_styles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "prompts_tools" ADD CONSTRAINT "prompts_tools_tool_id_tools_id_fk" FOREIGN KEY ("tool_id") REFERENCES "public"."tools"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "prompts_tools" ADD CONSTRAINT "prompts_tools_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "prompts_steps" ADD CONSTRAINT "prompts_steps_example_result_id_media_id_fk" FOREIGN KEY ("example_result_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "prompts_steps" ADD CONSTRAINT "prompts_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "prompts_example_results" ADD CONSTRAINT "prompts_example_results_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "prompts_example_results" ADD CONSTRAINT "prompts_example_results_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "prompts_faqs" ADD CONSTRAINT "prompts_faqs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "prompts" ADD CONSTRAINT "prompts_subject_id_subjects_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "prompts" ADD CONSTRAINT "prompts_art_style_id_art_styles_id_fk" FOREIGN KEY ("art_style_id") REFERENCES "public"."art_styles"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "prompts" ADD CONSTRAINT "prompts_content_type_id_content_types_id_fk" FOREIGN KEY ("content_type_id") REFERENCES "public"."content_types"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "prompts" ADD CONSTRAINT "prompts_cover_image_id_media_id_fk" FOREIGN KEY ("cover_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "prompts" ADD CONSTRAINT "prompts_verification_verified_by_id_users_id_fk" FOREIGN KEY ("verification_verified_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "prompts_rels" ADD CONSTRAINT "prompts_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "prompts_rels" ADD CONSTRAINT "prompts_rels_prompts_fk" FOREIGN KEY ("prompts_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_prompts_v_version_tools" ADD CONSTRAINT "_prompts_v_version_tools_tool_id_tools_id_fk" FOREIGN KEY ("tool_id") REFERENCES "public"."tools"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v_version_tools" ADD CONSTRAINT "_prompts_v_version_tools_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_prompts_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_prompts_v_version_steps" ADD CONSTRAINT "_prompts_v_version_steps_example_result_id_media_id_fk" FOREIGN KEY ("example_result_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v_version_steps" ADD CONSTRAINT "_prompts_v_version_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_prompts_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_prompts_v_version_example_results" ADD CONSTRAINT "_prompts_v_version_example_results_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v_version_example_results" ADD CONSTRAINT "_prompts_v_version_example_results_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_prompts_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_prompts_v_version_faqs" ADD CONSTRAINT "_prompts_v_version_faqs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_prompts_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_prompts_v" ADD CONSTRAINT "_prompts_v_parent_id_prompts_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."prompts"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v" ADD CONSTRAINT "_prompts_v_version_subject_id_subjects_id_fk" FOREIGN KEY ("version_subject_id") REFERENCES "public"."subjects"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v" ADD CONSTRAINT "_prompts_v_version_art_style_id_art_styles_id_fk" FOREIGN KEY ("version_art_style_id") REFERENCES "public"."art_styles"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v" ADD CONSTRAINT "_prompts_v_version_content_type_id_content_types_id_fk" FOREIGN KEY ("version_content_type_id") REFERENCES "public"."content_types"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v" ADD CONSTRAINT "_prompts_v_version_cover_image_id_media_id_fk" FOREIGN KEY ("version_cover_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v" ADD CONSTRAINT "_prompts_v_version_verification_verified_by_id_users_id_fk" FOREIGN KEY ("version_verification_verified_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v_rels" ADD CONSTRAINT "_prompts_v_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."_prompts_v"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_prompts_v_rels" ADD CONSTRAINT "_prompts_v_rels_prompts_fk" FOREIGN KEY ("prompts_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "customers_sessions" ADD CONSTRAINT "customers_sessions_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "customers_rels" ADD CONSTRAINT "customers_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "customers_rels" ADD CONSTRAINT "customers_rels_prompts_fk" FOREIGN KEY ("prompts_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_locked_documents"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_media_fk" FOREIGN KEY ("media_id") REFERENCES "public"."media"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_subjects_fk" FOREIGN KEY ("subjects_id") REFERENCES "public"."subjects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_art_styles_fk" FOREIGN KEY ("art_styles_id") REFERENCES "public"."art_styles"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_tools_fk" FOREIGN KEY ("tools_id") REFERENCES "public"."tools"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_content_types_fk" FOREIGN KEY ("content_types_id") REFERENCES "public"."content_types"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_prompts_fk" FOREIGN KEY ("prompts_id") REFERENCES "public"."prompts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_customers_fk" FOREIGN KEY ("customers_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."payload_preferences"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_users_fk" FOREIGN KEY ("users_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_customers_fk" FOREIGN KEY ("customers_id") REFERENCES "public"."customers"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_logo_id_media_id_fk" FOREIGN KEY ("logo_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "site_settings" ADD CONSTRAINT "site_settings_favicon_id_media_id_fk" FOREIGN KEY ("favicon_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "users_sessions_order_idx" ON "users_sessions" USING btree ("_order");
  CREATE INDEX "users_sessions_parent_id_idx" ON "users_sessions" USING btree ("_parent_id");
  CREATE INDEX "users_updated_at_idx" ON "users" USING btree ("updated_at");
  CREATE INDEX "users_created_at_idx" ON "users" USING btree ("created_at");
  CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");
  CREATE INDEX "media_updated_at_idx" ON "media" USING btree ("updated_at");
  CREATE INDEX "media_created_at_idx" ON "media" USING btree ("created_at");
  CREATE UNIQUE INDEX "media_filename_idx" ON "media" USING btree ("filename");
  CREATE INDEX "media_sizes_thumbnail_sizes_thumbnail_filename_idx" ON "media" USING btree ("sizes_thumbnail_filename");
  CREATE INDEX "media_sizes_card_sizes_card_filename_idx" ON "media" USING btree ("sizes_card_filename");
  CREATE UNIQUE INDEX "subjects_name_idx" ON "subjects" USING btree ("name");
  CREATE UNIQUE INDEX "subjects_slug_idx" ON "subjects" USING btree ("slug");
  CREATE INDEX "subjects_icon_idx" ON "subjects" USING btree ("icon_id");
  CREATE INDEX "subjects_updated_at_idx" ON "subjects" USING btree ("updated_at");
  CREATE INDEX "subjects_created_at_idx" ON "subjects" USING btree ("created_at");
  CREATE INDEX "art_styles_word_choice_guide_helps_order_idx" ON "art_styles_word_choice_guide_helps" USING btree ("_order");
  CREATE INDEX "art_styles_word_choice_guide_helps_parent_id_idx" ON "art_styles_word_choice_guide_helps" USING btree ("_parent_id");
  CREATE INDEX "art_styles_word_choice_guide_hurts_order_idx" ON "art_styles_word_choice_guide_hurts" USING btree ("_order");
  CREATE INDEX "art_styles_word_choice_guide_hurts_parent_id_idx" ON "art_styles_word_choice_guide_hurts" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "art_styles_name_idx" ON "art_styles" USING btree ("name");
  CREATE UNIQUE INDEX "art_styles_slug_idx" ON "art_styles" USING btree ("slug");
  CREATE INDEX "art_styles_updated_at_idx" ON "art_styles" USING btree ("updated_at");
  CREATE INDEX "art_styles_created_at_idx" ON "art_styles" USING btree ("created_at");
  CREATE UNIQUE INDEX "tools_name_idx" ON "tools" USING btree ("name");
  CREATE UNIQUE INDEX "tools_slug_idx" ON "tools" USING btree ("slug");
  CREATE INDEX "tools_updated_at_idx" ON "tools" USING btree ("updated_at");
  CREATE INDEX "tools_created_at_idx" ON "tools" USING btree ("created_at");
  CREATE UNIQUE INDEX "content_types_name_idx" ON "content_types" USING btree ("name");
  CREATE UNIQUE INDEX "content_types_slug_idx" ON "content_types" USING btree ("slug");
  CREATE INDEX "content_types_updated_at_idx" ON "content_types" USING btree ("updated_at");
  CREATE INDEX "content_types_created_at_idx" ON "content_types" USING btree ("created_at");
  CREATE INDEX "prompts_tools_order_idx" ON "prompts_tools" USING btree ("_order");
  CREATE INDEX "prompts_tools_parent_id_idx" ON "prompts_tools" USING btree ("_parent_id");
  CREATE INDEX "prompts_tools_tool_idx" ON "prompts_tools" USING btree ("tool_id");
  CREATE INDEX "prompts_steps_order_idx" ON "prompts_steps" USING btree ("_order");
  CREATE INDEX "prompts_steps_parent_id_idx" ON "prompts_steps" USING btree ("_parent_id");
  CREATE INDEX "prompts_steps_example_result_idx" ON "prompts_steps" USING btree ("example_result_id");
  CREATE INDEX "prompts_example_results_order_idx" ON "prompts_example_results" USING btree ("_order");
  CREATE INDEX "prompts_example_results_parent_id_idx" ON "prompts_example_results" USING btree ("_parent_id");
  CREATE INDEX "prompts_example_results_image_idx" ON "prompts_example_results" USING btree ("image_id");
  CREATE INDEX "prompts_faqs_order_idx" ON "prompts_faqs" USING btree ("_order");
  CREATE INDEX "prompts_faqs_parent_id_idx" ON "prompts_faqs" USING btree ("_parent_id");
  CREATE UNIQUE INDEX "prompts_slug_idx" ON "prompts" USING btree ("slug");
  CREATE INDEX "prompts_subject_idx" ON "prompts" USING btree ("subject_id");
  CREATE INDEX "prompts_art_style_idx" ON "prompts" USING btree ("art_style_id");
  CREATE INDEX "prompts_content_type_idx" ON "prompts" USING btree ("content_type_id");
  CREATE INDEX "prompts_cover_image_idx" ON "prompts" USING btree ("cover_image_id");
  CREATE INDEX "prompts_verification_verification_verified_by_idx" ON "prompts" USING btree ("verification_verified_by_id");
  CREATE INDEX "prompts_updated_at_idx" ON "prompts" USING btree ("updated_at");
  CREATE INDEX "prompts_created_at_idx" ON "prompts" USING btree ("created_at");
  CREATE INDEX "prompts__status_idx" ON "prompts" USING btree ("_status");
  CREATE INDEX "prompts_rels_order_idx" ON "prompts_rels" USING btree ("order");
  CREATE INDEX "prompts_rels_parent_idx" ON "prompts_rels" USING btree ("parent_id");
  CREATE INDEX "prompts_rels_path_idx" ON "prompts_rels" USING btree ("path");
  CREATE INDEX "prompts_rels_prompts_id_idx" ON "prompts_rels" USING btree ("prompts_id");
  CREATE INDEX "_prompts_v_version_tools_order_idx" ON "_prompts_v_version_tools" USING btree ("_order");
  CREATE INDEX "_prompts_v_version_tools_parent_id_idx" ON "_prompts_v_version_tools" USING btree ("_parent_id");
  CREATE INDEX "_prompts_v_version_tools_tool_idx" ON "_prompts_v_version_tools" USING btree ("tool_id");
  CREATE INDEX "_prompts_v_version_steps_order_idx" ON "_prompts_v_version_steps" USING btree ("_order");
  CREATE INDEX "_prompts_v_version_steps_parent_id_idx" ON "_prompts_v_version_steps" USING btree ("_parent_id");
  CREATE INDEX "_prompts_v_version_steps_example_result_idx" ON "_prompts_v_version_steps" USING btree ("example_result_id");
  CREATE INDEX "_prompts_v_version_example_results_order_idx" ON "_prompts_v_version_example_results" USING btree ("_order");
  CREATE INDEX "_prompts_v_version_example_results_parent_id_idx" ON "_prompts_v_version_example_results" USING btree ("_parent_id");
  CREATE INDEX "_prompts_v_version_example_results_image_idx" ON "_prompts_v_version_example_results" USING btree ("image_id");
  CREATE INDEX "_prompts_v_version_faqs_order_idx" ON "_prompts_v_version_faqs" USING btree ("_order");
  CREATE INDEX "_prompts_v_version_faqs_parent_id_idx" ON "_prompts_v_version_faqs" USING btree ("_parent_id");
  CREATE INDEX "_prompts_v_parent_idx" ON "_prompts_v" USING btree ("parent_id");
  CREATE INDEX "_prompts_v_version_version_slug_idx" ON "_prompts_v" USING btree ("version_slug");
  CREATE INDEX "_prompts_v_version_version_subject_idx" ON "_prompts_v" USING btree ("version_subject_id");
  CREATE INDEX "_prompts_v_version_version_art_style_idx" ON "_prompts_v" USING btree ("version_art_style_id");
  CREATE INDEX "_prompts_v_version_version_content_type_idx" ON "_prompts_v" USING btree ("version_content_type_id");
  CREATE INDEX "_prompts_v_version_version_cover_image_idx" ON "_prompts_v" USING btree ("version_cover_image_id");
  CREATE INDEX "_prompts_v_version_verification_version_verification_ver_idx" ON "_prompts_v" USING btree ("version_verification_verified_by_id");
  CREATE INDEX "_prompts_v_version_version_updated_at_idx" ON "_prompts_v" USING btree ("version_updated_at");
  CREATE INDEX "_prompts_v_version_version_created_at_idx" ON "_prompts_v" USING btree ("version_created_at");
  CREATE INDEX "_prompts_v_version_version__status_idx" ON "_prompts_v" USING btree ("version__status");
  CREATE INDEX "_prompts_v_created_at_idx" ON "_prompts_v" USING btree ("created_at");
  CREATE INDEX "_prompts_v_updated_at_idx" ON "_prompts_v" USING btree ("updated_at");
  CREATE INDEX "_prompts_v_latest_idx" ON "_prompts_v" USING btree ("latest");
  CREATE INDEX "_prompts_v_rels_order_idx" ON "_prompts_v_rels" USING btree ("order");
  CREATE INDEX "_prompts_v_rels_parent_idx" ON "_prompts_v_rels" USING btree ("parent_id");
  CREATE INDEX "_prompts_v_rels_path_idx" ON "_prompts_v_rels" USING btree ("path");
  CREATE INDEX "_prompts_v_rels_prompts_id_idx" ON "_prompts_v_rels" USING btree ("prompts_id");
  CREATE INDEX "customers_sessions_order_idx" ON "customers_sessions" USING btree ("_order");
  CREATE INDEX "customers_sessions_parent_id_idx" ON "customers_sessions" USING btree ("_parent_id");
  CREATE INDEX "customers_updated_at_idx" ON "customers" USING btree ("updated_at");
  CREATE INDEX "customers_created_at_idx" ON "customers" USING btree ("created_at");
  CREATE UNIQUE INDEX "customers_email_idx" ON "customers" USING btree ("email");
  CREATE INDEX "customers_rels_order_idx" ON "customers_rels" USING btree ("order");
  CREATE INDEX "customers_rels_parent_idx" ON "customers_rels" USING btree ("parent_id");
  CREATE INDEX "customers_rels_path_idx" ON "customers_rels" USING btree ("path");
  CREATE INDEX "customers_rels_prompts_id_idx" ON "customers_rels" USING btree ("prompts_id");
  CREATE UNIQUE INDEX "payload_kv_key_idx" ON "payload_kv" USING btree ("key");
  CREATE INDEX "payload_locked_documents_global_slug_idx" ON "payload_locked_documents" USING btree ("global_slug");
  CREATE INDEX "payload_locked_documents_updated_at_idx" ON "payload_locked_documents" USING btree ("updated_at");
  CREATE INDEX "payload_locked_documents_created_at_idx" ON "payload_locked_documents" USING btree ("created_at");
  CREATE INDEX "payload_locked_documents_rels_order_idx" ON "payload_locked_documents_rels" USING btree ("order");
  CREATE INDEX "payload_locked_documents_rels_parent_idx" ON "payload_locked_documents_rels" USING btree ("parent_id");
  CREATE INDEX "payload_locked_documents_rels_path_idx" ON "payload_locked_documents_rels" USING btree ("path");
  CREATE INDEX "payload_locked_documents_rels_users_id_idx" ON "payload_locked_documents_rels" USING btree ("users_id");
  CREATE INDEX "payload_locked_documents_rels_media_id_idx" ON "payload_locked_documents_rels" USING btree ("media_id");
  CREATE INDEX "payload_locked_documents_rels_subjects_id_idx" ON "payload_locked_documents_rels" USING btree ("subjects_id");
  CREATE INDEX "payload_locked_documents_rels_art_styles_id_idx" ON "payload_locked_documents_rels" USING btree ("art_styles_id");
  CREATE INDEX "payload_locked_documents_rels_tools_id_idx" ON "payload_locked_documents_rels" USING btree ("tools_id");
  CREATE INDEX "payload_locked_documents_rels_content_types_id_idx" ON "payload_locked_documents_rels" USING btree ("content_types_id");
  CREATE INDEX "payload_locked_documents_rels_prompts_id_idx" ON "payload_locked_documents_rels" USING btree ("prompts_id");
  CREATE INDEX "payload_locked_documents_rels_customers_id_idx" ON "payload_locked_documents_rels" USING btree ("customers_id");
  CREATE INDEX "payload_preferences_key_idx" ON "payload_preferences" USING btree ("key");
  CREATE INDEX "payload_preferences_updated_at_idx" ON "payload_preferences" USING btree ("updated_at");
  CREATE INDEX "payload_preferences_created_at_idx" ON "payload_preferences" USING btree ("created_at");
  CREATE INDEX "payload_preferences_rels_order_idx" ON "payload_preferences_rels" USING btree ("order");
  CREATE INDEX "payload_preferences_rels_parent_idx" ON "payload_preferences_rels" USING btree ("parent_id");
  CREATE INDEX "payload_preferences_rels_path_idx" ON "payload_preferences_rels" USING btree ("path");
  CREATE INDEX "payload_preferences_rels_users_id_idx" ON "payload_preferences_rels" USING btree ("users_id");
  CREATE INDEX "payload_preferences_rels_customers_id_idx" ON "payload_preferences_rels" USING btree ("customers_id");
  CREATE INDEX "payload_migrations_updated_at_idx" ON "payload_migrations" USING btree ("updated_at");
  CREATE INDEX "payload_migrations_created_at_idx" ON "payload_migrations" USING btree ("created_at");
  CREATE INDEX "site_settings_logo_idx" ON "site_settings" USING btree ("logo_id");
  CREATE INDEX "site_settings_favicon_idx" ON "site_settings" USING btree ("favicon_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "users_sessions" CASCADE;
  DROP TABLE "users" CASCADE;
  DROP TABLE "media" CASCADE;
  DROP TABLE "subjects" CASCADE;
  DROP TABLE "art_styles_word_choice_guide_helps" CASCADE;
  DROP TABLE "art_styles_word_choice_guide_hurts" CASCADE;
  DROP TABLE "art_styles" CASCADE;
  DROP TABLE "tools" CASCADE;
  DROP TABLE "content_types" CASCADE;
  DROP TABLE "prompts_tools" CASCADE;
  DROP TABLE "prompts_steps" CASCADE;
  DROP TABLE "prompts_example_results" CASCADE;
  DROP TABLE "prompts_faqs" CASCADE;
  DROP TABLE "prompts" CASCADE;
  DROP TABLE "prompts_rels" CASCADE;
  DROP TABLE "_prompts_v_version_tools" CASCADE;
  DROP TABLE "_prompts_v_version_steps" CASCADE;
  DROP TABLE "_prompts_v_version_example_results" CASCADE;
  DROP TABLE "_prompts_v_version_faqs" CASCADE;
  DROP TABLE "_prompts_v" CASCADE;
  DROP TABLE "_prompts_v_rels" CASCADE;
  DROP TABLE "customers_sessions" CASCADE;
  DROP TABLE "customers" CASCADE;
  DROP TABLE "customers_rels" CASCADE;
  DROP TABLE "payload_kv" CASCADE;
  DROP TABLE "payload_locked_documents" CASCADE;
  DROP TABLE "payload_locked_documents_rels" CASCADE;
  DROP TABLE "payload_preferences" CASCADE;
  DROP TABLE "payload_preferences_rels" CASCADE;
  DROP TABLE "payload_migrations" CASCADE;
  DROP TABLE "ad_settings" CASCADE;
  DROP TABLE "site_settings" CASCADE;
  DROP TYPE "public"."enum_prompts_tools_fit";
  DROP TYPE "public"."enum_prompts_status";
  DROP TYPE "public"."enum__prompts_v_version_tools_fit";
  DROP TYPE "public"."enum__prompts_v_version_status";`)
}
