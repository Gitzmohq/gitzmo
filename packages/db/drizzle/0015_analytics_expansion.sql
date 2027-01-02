-- Expand analytics daily rollups and add time-range indexes for analytics queries.

ALTER TABLE "analytics_daily" ADD COLUMN "prs_closed" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD COLUMN "additions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD COLUMN "deletions" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD COLUMN "reviews_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD COLUMN "comments_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD COLUMN "ai_reviews" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD COLUMN "ai_findings" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD COLUMN "ai_cost_usd" double precision DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD COLUMN "bugs_opened" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD COLUMN "bugs_resolved" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX "pull_request_metric_org_ready_idx" ON "pull_request_metric" USING btree ("org_id","ready_at");--> statement-breakpoint
CREATE INDEX "pull_request_metric_repo_ready_idx" ON "pull_request_metric" USING btree ("repo_id","ready_at");--> statement-breakpoint
CREATE INDEX "git_commit_repo_authored_idx" ON "git_commit" USING btree ("repo_id","authored_at");--> statement-breakpoint
CREATE INDEX "git_commit_org_authored_idx" ON "git_commit" USING btree ("org_id","authored_at");--> statement-breakpoint
CREATE INDEX "pull_request_review_org_submitted_idx" ON "pull_request_review" USING btree ("org_id","submitted_at");--> statement-breakpoint
CREATE INDEX "pull_request_review_repo_submitted_idx" ON "pull_request_review" USING btree ("repo_id","submitted_at");--> statement-breakpoint
CREATE INDEX "github_comment_org_created_idx" ON "github_comment" USING btree ("org_id","github_created_at");--> statement-breakpoint
CREATE INDEX "github_comment_repo_created_idx" ON "github_comment" USING btree ("repo_id","github_created_at");--> statement-breakpoint
CREATE INDEX "github_comment_pr_created_idx" ON "github_comment" USING btree ("pull_request_id","github_created_at");--> statement-breakpoint
CREATE INDEX "check_run_repo_head_sha_idx" ON "check_run" USING btree ("repo_id","head_sha");--> statement-breakpoint
CREATE INDEX "check_run_org_completed_idx" ON "check_run" USING btree ("org_id","completed_at");--> statement-breakpoint
CREATE INDEX "workflow_run_repo_created_idx" ON "workflow_run" USING btree ("repo_id","github_created_at");--> statement-breakpoint
CREATE INDEX "workflow_run_org_created_idx" ON "workflow_run" USING btree ("org_id","github_created_at");--> statement-breakpoint
CREATE INDEX "workflow_run_repo_name_created_idx" ON "workflow_run" USING btree ("repo_id","name","github_created_at");
