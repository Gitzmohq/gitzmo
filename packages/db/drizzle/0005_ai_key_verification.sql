ALTER TABLE "org_ai_settings" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "org_ai_settings" ADD COLUMN "last_verification_error" text;
