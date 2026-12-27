-- Analytics tables and pull_request metric columns.
-- pull_request already has RLS, FORCE, and grants from 0003_github_connect.

ALTER TABLE "pull_request" ADD COLUMN "author_is_bot" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pull_request" ADD COLUMN "additions" integer;--> statement-breakpoint
ALTER TABLE "pull_request" ADD COLUMN "deletions" integer;--> statement-breakpoint
ALTER TABLE "pull_request" ADD COLUMN "labels_json" text DEFAULT '[]' NOT NULL;--> statement-breakpoint
CREATE TABLE "analytics_sync_cursor" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text,
	"cursor_key" text NOT NULL,
	"cursor_value" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'idle' NOT NULL,
	"progress_json" text,
	"error" text,
	"covered_from" timestamp with time zone,
	"covered_to" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "pull_request_event" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text NOT NULL,
	"event_type" text NOT NULL,
	"actor_login" text,
	"payload_json" text,
	"occurred_at" timestamp with time zone NOT NULL,
	"github_event_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "pull_request_metric" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text NOT NULL,
	"author_login" text,
	"author_is_bot" boolean DEFAULT false NOT NULL,
	"additions" integer DEFAULT 0 NOT NULL,
	"deletions" integer DEFAULT 0 NOT NULL,
	"labels_json" text DEFAULT '[]' NOT NULL,
	"ready_at" timestamp with time zone,
	"first_human_review_at" timestamp with time zone,
	"first_approval_at" timestamp with time zone,
	"merged_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"time_to_first_human_review_seconds" integer,
	"time_to_first_approval_seconds" integer,
	"time_to_merge_seconds" integer,
	"human_review_count" integer DEFAULT 0 NOT NULL,
	"changes_requested_count" integer DEFAULT 0 NOT NULL,
	"bot_review_count" integer DEFAULT 0 NOT NULL,
	"ci_failure_count" integer DEFAULT 0 NOT NULL,
	"gitzmo_ai_review_count" integer DEFAULT 0 NOT NULL,
	"computed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "analytics_daily" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"day" text NOT NULL,
	"commits_count" integer DEFAULT 0 NOT NULL,
	"prs_opened" integer DEFAULT 0 NOT NULL,
	"prs_merged" integer DEFAULT 0 NOT NULL,
	"active_contributors" integer DEFAULT 0 NOT NULL,
	"ci_successes" integer DEFAULT 0 NOT NULL,
	"ci_failures" integer DEFAULT 0 NOT NULL,
	"ci_duration_seconds" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "contributor_identity" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"github_login" text,
	"email" text,
	"display_name" text,
	"is_bot" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "analytics_sync_cursor" ADD CONSTRAINT "analytics_sync_cursor_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_sync_cursor" ADD CONSTRAINT "analytics_sync_cursor_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_event" ADD CONSTRAINT "pull_request_event_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_event" ADD CONSTRAINT "pull_request_event_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_event" ADD CONSTRAINT "pull_request_event_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_metric" ADD CONSTRAINT "pull_request_metric_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_metric" ADD CONSTRAINT "pull_request_metric_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_metric" ADD CONSTRAINT "pull_request_metric_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD CONSTRAINT "analytics_daily_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analytics_daily" ADD CONSTRAINT "analytics_daily_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contributor_identity" ADD CONSTRAINT "contributor_identity_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_sync_cursor_org_repo_key_uidx" ON "analytics_sync_cursor" USING btree ("org_id","repo_id","cursor_key") WHERE "repo_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_sync_cursor_org_key_uidx" ON "analytics_sync_cursor" USING btree ("org_id","cursor_key") WHERE "repo_id" is null;--> statement-breakpoint
CREATE INDEX "analytics_sync_cursor_org_status_idx" ON "analytics_sync_cursor" USING btree ("org_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "pull_request_event_org_github_event_uidx" ON "pull_request_event" USING btree ("org_id","github_event_id") WHERE "github_event_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "pull_request_event_pr_type_at_actor_uidx" ON "pull_request_event" USING btree ("pull_request_id","event_type","occurred_at","actor_login");--> statement-breakpoint
CREATE INDEX "pull_request_event_pr_occurred_idx" ON "pull_request_event" USING btree ("pull_request_id","occurred_at");--> statement-breakpoint
CREATE INDEX "pull_request_event_repo_occurred_idx" ON "pull_request_event" USING btree ("repo_id","occurred_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pull_request_metric_pull_request_id_uidx" ON "pull_request_metric" USING btree ("pull_request_id");--> statement-breakpoint
CREATE INDEX "pull_request_metric_org_repo_idx" ON "pull_request_metric" USING btree ("org_id","repo_id");--> statement-breakpoint
CREATE INDEX "pull_request_metric_repo_merged_idx" ON "pull_request_metric" USING btree ("repo_id","merged_at");--> statement-breakpoint
CREATE UNIQUE INDEX "analytics_daily_repo_day_uidx" ON "analytics_daily" USING btree ("repo_id","day");--> statement-breakpoint
CREATE INDEX "analytics_daily_org_day_idx" ON "analytics_daily" USING btree ("org_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "contributor_identity_org_login_uidx" ON "contributor_identity" USING btree ("org_id","github_login") WHERE "github_login" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "contributor_identity_org_email_uidx" ON "contributor_identity" USING btree ("org_id","email") WHERE "email" is not null;--> statement-breakpoint
alter table "analytics_sync_cursor" enable row level security;--> statement-breakpoint
alter table "pull_request_event" enable row level security;--> statement-breakpoint
alter table "pull_request_metric" enable row level security;--> statement-breakpoint
alter table "analytics_daily" enable row level security;--> statement-breakpoint
alter table "contributor_identity" enable row level security;--> statement-breakpoint
do $$ begin
  create policy analytics_sync_cursor_org_isolation on "analytics_sync_cursor"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy pull_request_event_org_isolation on "pull_request_event"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy pull_request_metric_org_isolation on "pull_request_metric"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy analytics_daily_org_isolation on "analytics_daily"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy contributor_identity_org_isolation on "contributor_identity"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on
  "analytics_sync_cursor",
  "pull_request_event",
  "pull_request_metric",
  "analytics_daily",
  "contributor_identity"
to gitzmo_app;--> statement-breakpoint
alter table "analytics_sync_cursor" force row level security;--> statement-breakpoint
alter table "pull_request_event" force row level security;--> statement-breakpoint
alter table "pull_request_metric" force row level security;--> statement-breakpoint
alter table "analytics_daily" force row level security;--> statement-breakpoint
alter table "contributor_identity" force row level security;
