CREATE TABLE "bug_detection" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text,
	"commit_sha" text,
	"branch" text,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"category" text NOT NULL,
	"language" text NOT NULL,
	"severity" text NOT NULL,
	"confidence" integer NOT NULL,
	"file_path" text NOT NULL,
	"start_line" integer NOT NULL,
	"end_line" integer NOT NULL,
	"rule_source" text NOT NULL,
	"trigger_trace" text NOT NULL,
	"reproduction" text NOT NULL,
	"suggested_patch" text,
	"status" text DEFAULT 'open' NOT NULL,
	"verifier" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "bug_detection" ADD CONSTRAINT "bug_detection_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bug_detection" ADD CONSTRAINT "bug_detection_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bug_detection" ADD CONSTRAINT "bug_detection_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "bug_detection_org_repo_slug_uidx" ON "bug_detection" USING btree ("org_id","repo_id","slug");--> statement-breakpoint
CREATE INDEX "bug_detection_org_repo_status_idx" ON "bug_detection" USING btree ("org_id","repo_id","status");--> statement-breakpoint
CREATE INDEX "bug_detection_org_severity_idx" ON "bug_detection" USING btree ("org_id","severity");--> statement-breakpoint
CREATE INDEX "bug_detection_org_language_idx" ON "bug_detection" USING btree ("org_id","language");--> statement-breakpoint
CREATE INDEX "bug_detection_org_verifier_idx" ON "bug_detection" USING btree ("org_id","verifier");--> statement-breakpoint
CREATE INDEX "bug_detection_org_created_idx" ON "bug_detection" USING btree ("org_id","created_at");--> statement-breakpoint
alter table "bug_detection" enable row level security;--> statement-breakpoint
do $$ begin
  create policy bug_detection_org_isolation on "bug_detection"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on "bug_detection" to gitzmo_app;--> statement-breakpoint
alter table "bug_detection" force row level security;
