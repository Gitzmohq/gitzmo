ALTER TABLE "github_installation" ADD COLUMN "account_id" text;--> statement-breakpoint
ALTER TABLE "github_installation" ADD COLUMN "repository_selection" text;--> statement-breakpoint
ALTER TABLE "github_installation" ADD COLUMN "uninstalled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "github_installation" ADD COLUMN "encrypted_token" text;--> statement-breakpoint
ALTER TABLE "github_installation" ADD COLUMN "token_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "github_installation" ADD COLUMN "token_kek_id" text;--> statement-breakpoint
ALTER TABLE "repo" ADD COLUMN "installation_id" text;--> statement-breakpoint
ALTER TABLE "repo" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "repo" ADD COLUMN "private" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "repo" ADD COLUMN "html_url" text;--> statement-breakpoint
ALTER TABLE "repo" ADD COLUMN "sync_status" text DEFAULT 'idle' NOT NULL;--> statement-breakpoint
ALTER TABLE "repo" ADD COLUMN "last_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "repo" ALTER COLUMN "enabled" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "repo" ALTER COLUMN "enabled" SET DATA TYPE boolean USING (CASE WHEN "enabled" IN ('true', 't', '1') THEN true ELSE false END);--> statement-breakpoint
ALTER TABLE "repo" ALTER COLUMN "enabled" SET DEFAULT true;--> statement-breakpoint
ALTER TABLE "repo" ADD CONSTRAINT "repo_installation_id_github_installation_id_fk" FOREIGN KEY ("installation_id") REFERENCES "public"."github_installation"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE TABLE "pull_request" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"github_id" text NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"state" text NOT NULL,
	"draft" boolean DEFAULT false NOT NULL,
	"author_login" text,
	"author_avatar_url" text,
	"head_sha" text,
	"base_ref" text,
	"head_ref" text,
	"html_url" text,
	"checks_status" text DEFAULT 'unknown' NOT NULL,
	"github_created_at" timestamp with time zone,
	"github_updated_at" timestamp with time zone,
	"merged_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "git_commit" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text,
	"sha" text NOT NULL,
	"message" text,
	"author_login" text,
	"author_name" text,
	"authored_at" timestamp with time zone,
	"html_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "pull_request_review" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text NOT NULL,
	"github_id" text NOT NULL,
	"state" text NOT NULL,
	"author_login" text,
	"submitted_at" timestamp with time zone,
	"html_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "github_comment" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text,
	"github_id" text NOT NULL,
	"kind" text NOT NULL,
	"author_login" text,
	"path" text,
	"line" integer,
	"github_created_at" timestamp with time zone,
	"github_updated_at" timestamp with time zone,
	"html_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "check_run" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"github_id" text NOT NULL,
	"name" text NOT NULL,
	"status" text NOT NULL,
	"conclusion" text,
	"head_sha" text,
	"html_url" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "workflow_run" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"github_id" text NOT NULL,
	"name" text,
	"status" text NOT NULL,
	"conclusion" text,
	"head_sha" text,
	"event" text,
	"html_url" text,
	"run_number" integer,
	"github_created_at" timestamp with time zone,
	"github_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "github_install_state" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"user_id" text NOT NULL,
	"nonce" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "job_queue" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text,
	"name" text NOT NULL,
	"payload" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"run_at" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "webhook_delivery" ADD COLUMN "action" text;--> statement-breakpoint
ALTER TABLE "webhook_delivery" ADD COLUMN "payload" text;--> statement-breakpoint
ALTER TABLE "webhook_delivery" ADD COLUMN "attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "webhook_delivery" ADD COLUMN "last_error" text;--> statement-breakpoint
ALTER TABLE "webhook_delivery" ADD COLUMN "processed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "webhook_delivery" ALTER COLUMN "status" SET DEFAULT 'queued';--> statement-breakpoint
ALTER TABLE "pull_request" ADD CONSTRAINT "pull_request_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request" ADD CONSTRAINT "pull_request_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_commit" ADD CONSTRAINT "git_commit_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_commit" ADD CONSTRAINT "git_commit_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_commit" ADD CONSTRAINT "git_commit_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_review" ADD CONSTRAINT "pull_request_review_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_review" ADD CONSTRAINT "pull_request_review_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_review" ADD CONSTRAINT "pull_request_review_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_comment" ADD CONSTRAINT "github_comment_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_comment" ADD CONSTRAINT "github_comment_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_comment" ADD CONSTRAINT "github_comment_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "check_run" ADD CONSTRAINT "check_run_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "check_run" ADD CONSTRAINT "check_run_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_run" ADD CONSTRAINT "workflow_run_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workflow_run" ADD CONSTRAINT "workflow_run_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "github_install_state" ADD CONSTRAINT "github_install_state_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_queue" ADD CONSTRAINT "job_queue_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pull_request_repo_github_id_uidx" ON "pull_request" USING btree ("repo_id","github_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pull_request_repo_number_uidx" ON "pull_request" USING btree ("repo_id","number");--> statement-breakpoint
CREATE UNIQUE INDEX "git_commit_repo_sha_uidx" ON "git_commit" USING btree ("repo_id","sha");--> statement-breakpoint
CREATE UNIQUE INDEX "pull_request_review_github_id_uidx" ON "pull_request_review" USING btree ("github_id");--> statement-breakpoint
CREATE UNIQUE INDEX "github_comment_kind_github_id_uidx" ON "github_comment" USING btree ("kind","github_id");--> statement-breakpoint
CREATE UNIQUE INDEX "check_run_repo_github_id_uidx" ON "check_run" USING btree ("repo_id","github_id");--> statement-breakpoint
CREATE UNIQUE INDEX "workflow_run_repo_github_id_uidx" ON "workflow_run" USING btree ("repo_id","github_id");--> statement-breakpoint
CREATE UNIQUE INDEX "github_install_state_nonce_uidx" ON "github_install_state" USING btree ("nonce");--> statement-breakpoint
CREATE INDEX "job_queue_status_run_at_idx" ON "job_queue" USING btree ("status","run_at");--> statement-breakpoint
-- RLS for new tenant tables
alter table "pull_request" enable row level security;--> statement-breakpoint
alter table "git_commit" enable row level security;--> statement-breakpoint
alter table "pull_request_review" enable row level security;--> statement-breakpoint
alter table "github_comment" enable row level security;--> statement-breakpoint
alter table "check_run" enable row level security;--> statement-breakpoint
alter table "workflow_run" enable row level security;--> statement-breakpoint
alter table "github_install_state" enable row level security;--> statement-breakpoint
alter table "job_queue" enable row level security;--> statement-breakpoint
do $$ begin
  create policy pull_request_org_isolation on "pull_request"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy git_commit_org_isolation on "git_commit"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy pull_request_review_org_isolation on "pull_request_review"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy github_comment_org_isolation on "github_comment"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy check_run_org_isolation on "check_run"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy workflow_run_org_isolation on "workflow_run"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy github_install_state_org_isolation on "github_install_state"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy job_queue_org_isolation on "job_queue"
    using ("org_id" is null or "org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" is null or "org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
-- Least-privilege app role + FORCE RLS (migrations stay as table owner / superuser)
do $$ begin
  create role gitzmo_app nologin;
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  execute format('grant gitzmo_app to %I', current_user);
exception when others then null; end $$;--> statement-breakpoint
grant usage on schema public to gitzmo_app;--> statement-breakpoint
grant select, insert, update, delete on
  "member",
  "invitation",
  "team",
  "team_member",
  "github_installation",
  "repo",
  "webhook_delivery",
  "audit_log",
  "pull_request",
  "git_commit",
  "pull_request_review",
  "github_comment",
  "check_run",
  "workflow_run",
  "github_install_state",
  "job_queue",
  "organization",
  "user",
  "session",
  "account",
  "verification",
  "jwks",
  "apikey"
to gitzmo_app;--> statement-breakpoint
revoke update, delete on "audit_log" from gitzmo_app;--> statement-breakpoint
alter table "member" force row level security;--> statement-breakpoint
alter table "invitation" force row level security;--> statement-breakpoint
alter table "team" force row level security;--> statement-breakpoint
alter table "team_member" force row level security;--> statement-breakpoint
alter table "github_installation" force row level security;--> statement-breakpoint
alter table "repo" force row level security;--> statement-breakpoint
alter table "webhook_delivery" force row level security;--> statement-breakpoint
alter table "audit_log" force row level security;--> statement-breakpoint
alter table "pull_request" force row level security;--> statement-breakpoint
alter table "git_commit" force row level security;--> statement-breakpoint
alter table "pull_request_review" force row level security;--> statement-breakpoint
alter table "github_comment" force row level security;--> statement-breakpoint
alter table "check_run" force row level security;--> statement-breakpoint
alter table "workflow_run" force row level security;--> statement-breakpoint
alter table "github_install_state" force row level security;--> statement-breakpoint
alter table "job_queue" force row level security;
