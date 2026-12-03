ALTER TABLE "batches" ADD COLUMN "open_levels" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
UPDATE "batches" SET "open_levels" = jsonb_build_array("open_level"), "open_level" = NULL WHERE "open_level" IS NOT NULL;
