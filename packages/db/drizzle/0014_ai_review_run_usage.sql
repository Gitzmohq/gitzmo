ALTER TABLE "ai_review_run" ADD COLUMN "prompt_tokens" integer;--> statement-breakpoint
ALTER TABLE "ai_review_run" ADD COLUMN "completion_tokens" integer;--> statement-breakpoint
ALTER TABLE "ai_review_run" ADD COLUMN "estimated_cost_usd" double precision;--> statement-breakpoint
ALTER TABLE "ai_review_run" ADD COLUMN "skip_reason" text;--> statement-breakpoint
CREATE INDEX "ai_review_run_org_status_created_idx" ON "ai_review_run" USING btree ("org_id","status","created_at");--> statement-breakpoint
CREATE INDEX "pull_request_org_state_updated_idx" ON "pull_request" USING btree ("org_id","state","github_updated_at");--> statement-breakpoint
CREATE INDEX "pull_request_org_author_idx" ON "pull_request" USING btree ("org_id","author_login");
