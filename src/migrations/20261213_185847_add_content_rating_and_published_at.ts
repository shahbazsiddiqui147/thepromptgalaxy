import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_prompts_content_rating" AS ENUM('general', 'teen', 'mature');
  CREATE TYPE "public"."enum__prompts_v_version_content_rating" AS ENUM('general', 'teen', 'mature');
  ALTER TABLE "prompts" ADD COLUMN "content_rating" "enum_prompts_content_rating" DEFAULT 'general';
  ALTER TABLE "prompts" ADD COLUMN "published_at" timestamp(3) with time zone;
  ALTER TABLE "_prompts_v" ADD COLUMN "version_content_rating" "enum__prompts_v_version_content_rating" DEFAULT 'general';
  ALTER TABLE "_prompts_v" ADD COLUMN "version_published_at" timestamp(3) with time zone;`)

  // Backfill (hand-written, not generated): prompts that are already live get
  // their creation date as the publish date, so "newest" ordering and the slug
  // lock work for existing content. Existing rows already read 'general' from
  // the column default.
  await db.execute(sql`
  UPDATE "prompts" SET "published_at" = "created_at" WHERE "_status" = 'published' AND "published_at" IS NULL;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "prompts" DROP COLUMN "content_rating";
  ALTER TABLE "prompts" DROP COLUMN "published_at";
  ALTER TABLE "_prompts_v" DROP COLUMN "version_content_rating";
  ALTER TABLE "_prompts_v" DROP COLUMN "version_published_at";
  DROP TYPE "public"."enum_prompts_content_rating";
  DROP TYPE "public"."enum__prompts_v_version_content_rating";`)
}
