CREATE TABLE "org_ai_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"base_url" text,
	"encrypted_api_key" text NOT NULL,
	"key_kek_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "repo_review_settings" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"ignore_paths" text DEFAULT '[]' NOT NULL,
	"strictness" text DEFAULT 'medium' NOT NULL,
	"review_drafts" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "ai_review_run" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text NOT NULL,
	"pull_number" integer NOT NULL,
	"head_sha" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"outcome" text,
	"summary" text,
	"findings_json" text,
	"finding_count" integer DEFAULT 0 NOT NULL,
	"check_run_github_id" text,
	"trigger" text DEFAULT 'webhook' NOT NULL,
	"error" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "org_ai_settings" ADD CONSTRAINT "org_ai_settings_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repo_review_settings" ADD CONSTRAINT "repo_review_settings_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repo_review_settings" ADD CONSTRAINT "repo_review_settings_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_review_run" ADD CONSTRAINT "ai_review_run_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_review_run" ADD CONSTRAINT "ai_review_run_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_review_run" ADD CONSTRAINT "ai_review_run_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "org_ai_settings_org_id_uidx" ON "org_ai_settings" USING btree ("org_id");--> statement-breakpoint
CREATE UNIQUE INDEX "repo_review_settings_repo_id_uidx" ON "repo_review_settings" USING btree ("repo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "repo_review_settings_org_repo_uidx" ON "repo_review_settings" USING btree ("org_id","repo_id");--> statement-breakpoint
CREATE INDEX "ai_review_run_repo_pr_idx" ON "ai_review_run" USING btree ("repo_id","pull_number");--> statement-breakpoint
CREATE INDEX "ai_review_run_org_created_idx" ON "ai_review_run" USING btree ("org_id","created_at");--> statement-breakpoint
alter table "org_ai_settings" enable row level security;--> statement-breakpoint
alter table "repo_review_settings" enable row level security;--> statement-breakpoint
alter table "ai_review_run" enable row level security;--> statement-breakpoint
do $$ begin
  create policy org_ai_settings_org_isolation on "org_ai_settings"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy repo_review_settings_org_isolation on "repo_review_settings"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy ai_review_run_org_isolation on "ai_review_run"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on
  "org_ai_settings",
  "repo_review_settings",
  "ai_review_run"
to gitzmo_app;--> statement-breakpoint
alter table "org_ai_settings" force row level security;--> statement-breakpoint
alter table "repo_review_settings" force row level security;--> statement-breakpoint
alter table "ai_review_run" force row level security;
