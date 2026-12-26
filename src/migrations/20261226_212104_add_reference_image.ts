import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "prompts" ADD COLUMN "reference_image_id" integer;
  ALTER TABLE "_prompts_v" ADD COLUMN "version_reference_image_id" integer;
  ALTER TABLE "prompts" ADD CONSTRAINT "prompts_reference_image_id_media_id_fk" FOREIGN KEY ("reference_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_prompts_v" ADD CONSTRAINT "_prompts_v_version_reference_image_id_media_id_fk" FOREIGN KEY ("version_reference_image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "prompts_reference_image_idx" ON "prompts" USING btree ("reference_image_id");
  CREATE INDEX "_prompts_v_version_version_reference_image_idx" ON "_prompts_v" USING btree ("version_reference_image_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "prompts" DROP CONSTRAINT "prompts_reference_image_id_media_id_fk";
  
  ALTER TABLE "_prompts_v" DROP CONSTRAINT "_prompts_v_version_reference_image_id_media_id_fk";
  
  DROP INDEX "prompts_reference_image_idx";
  DROP INDEX "_prompts_v_version_version_reference_image_idx";
  ALTER TABLE "prompts" DROP COLUMN "reference_image_id";
  ALTER TABLE "_prompts_v" DROP COLUMN "version_reference_image_id";`)
}
