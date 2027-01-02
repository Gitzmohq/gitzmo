ALTER TABLE "user" ADD COLUMN "is_instance_admin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "user"
SET "is_instance_admin" = true
WHERE id = (
  SELECT id FROM "user" ORDER BY "created_at" ASC, id ASC LIMIT 1
);
