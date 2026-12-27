CREATE TABLE "code_snapshot" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"commit_sha" text NOT NULL,
	"kind" text DEFAULT 'default' NOT NULL,
	"parser_version" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"progress_json" text,
	"file_count" integer DEFAULT 0 NOT NULL,
	"dependency_count" integer DEFAULT 0 NOT NULL,
	"cycle_count" integer DEFAULT 0 NOT NULL,
	"skipped_file_count" integer DEFAULT 0 NOT NULL,
	"health_grade" text,
	"health_score" integer,
	"health_components_json" text,
	"error" text,
	"indexed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "code_blob_analysis" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"blob_sha" text NOT NULL,
	"language" text,
	"parser_version" text NOT NULL,
	"imports_json" jsonb NOT NULL,
	"exports_json" jsonb NOT NULL,
	"loc" integer,
	"function_count" integer,
	"cyclomatic_complexity" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "code_file_metric" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"snapshot_id" text NOT NULL,
	"path" text NOT NULL,
	"directory" text DEFAULT '' NOT NULL,
	"language" text,
	"blob_sha" text,
	"loc" integer,
	"function_count" integer,
	"cyclomatic_complexity" integer,
	"commits_30d" integer DEFAULT 0 NOT NULL,
	"commits_90d" integer DEFAULT 0 NOT NULL,
	"commits_365d" integer DEFAULT 0 NOT NULL,
	"author_count" integer DEFAULT 0 NOT NULL,
	"top_authors_json" jsonb NOT NULL,
	"fan_in" integer DEFAULT 0 NOT NULL,
	"fan_out" integer DEFAULT 0 NOT NULL,
	"instability" double precision,
	"cycle_id" integer,
	"cluster_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "code_dependency" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"snapshot_id" text NOT NULL,
	"source_path" text NOT NULL,
	"target_path" text,
	"external_name" text,
	"kind" text DEFAULT 'import' NOT NULL,
	"line" integer,
	"type_only" integer DEFAULT 0 NOT NULL,
	"resolution" text DEFAULT 'unresolved' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "git_commit_file" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"commit_sha" text NOT NULL,
	"path" text NOT NULL,
	"previous_path" text,
	"change_type" text NOT NULL,
	"additions" integer,
	"deletions" integer,
	"authored_at" timestamp with time zone,
	"author_name" text,
	"author_email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "code_coupling" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"snapshot_id" text NOT NULL,
	"path_a" text NOT NULL,
	"path_b" text NOT NULL,
	"support_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pull_request_file" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text NOT NULL,
	"head_sha" text NOT NULL,
	"path" text NOT NULL,
	"previous_path" text,
	"status" text NOT NULL,
	"additions" integer,
	"deletions" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pull_request_impact" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text NOT NULL,
	"head_sha" text NOT NULL,
	"base_sha" text,
	"snapshot_id" text,
	"status" text DEFAULT 'queued' NOT NULL,
	"risk_level" text,
	"summary_json" jsonb,
	"affected_files_json" jsonb,
	"new_cycles_json" jsonb,
	"affected_tests_json" jsonb,
	"suggested_reviewers_json" jsonb,
	"error" text,
	"computed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "code_snapshot" ADD CONSTRAINT "code_snapshot_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_snapshot" ADD CONSTRAINT "code_snapshot_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_blob_analysis" ADD CONSTRAINT "code_blob_analysis_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_blob_analysis" ADD CONSTRAINT "code_blob_analysis_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_file_metric" ADD CONSTRAINT "code_file_metric_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_file_metric" ADD CONSTRAINT "code_file_metric_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_file_metric" ADD CONSTRAINT "code_file_metric_snapshot_id_code_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."code_snapshot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_dependency" ADD CONSTRAINT "code_dependency_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_dependency" ADD CONSTRAINT "code_dependency_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_dependency" ADD CONSTRAINT "code_dependency_snapshot_id_code_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."code_snapshot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_commit_file" ADD CONSTRAINT "git_commit_file_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "git_commit_file" ADD CONSTRAINT "git_commit_file_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_coupling" ADD CONSTRAINT "code_coupling_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_coupling" ADD CONSTRAINT "code_coupling_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_coupling" ADD CONSTRAINT "code_coupling_snapshot_id_code_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."code_snapshot"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_file" ADD CONSTRAINT "pull_request_file_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_file" ADD CONSTRAINT "pull_request_file_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_file" ADD CONSTRAINT "pull_request_file_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_impact" ADD CONSTRAINT "pull_request_impact_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_impact" ADD CONSTRAINT "pull_request_impact_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_impact" ADD CONSTRAINT "pull_request_impact_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pull_request_impact" ADD CONSTRAINT "pull_request_impact_snapshot_id_code_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."code_snapshot"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "code_snapshot_repo_commit_parser_uidx" ON "code_snapshot" USING btree ("repo_id","commit_sha","parser_version");--> statement-breakpoint
CREATE INDEX "code_snapshot_org_repo_status_idx" ON "code_snapshot" USING btree ("org_id","repo_id","status");--> statement-breakpoint
CREATE INDEX "code_snapshot_repo_indexed_idx" ON "code_snapshot" USING btree ("repo_id","indexed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "code_blob_analysis_repo_blob_parser_uidx" ON "code_blob_analysis" USING btree ("repo_id","blob_sha","parser_version");--> statement-breakpoint
CREATE INDEX "code_blob_analysis_org_repo_idx" ON "code_blob_analysis" USING btree ("org_id","repo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "code_file_metric_snapshot_path_uidx" ON "code_file_metric" USING btree ("snapshot_id","path");--> statement-breakpoint
CREATE INDEX "code_file_metric_org_repo_idx" ON "code_file_metric" USING btree ("org_id","repo_id");--> statement-breakpoint
CREATE INDEX "code_file_metric_snapshot_dir_idx" ON "code_file_metric" USING btree ("snapshot_id","directory");--> statement-breakpoint
CREATE INDEX "code_file_metric_snapshot_churn_idx" ON "code_file_metric" USING btree ("snapshot_id","commits_90d");--> statement-breakpoint
CREATE INDEX "code_dependency_snapshot_source_idx" ON "code_dependency" USING btree ("snapshot_id","source_path");--> statement-breakpoint
CREATE INDEX "code_dependency_snapshot_target_idx" ON "code_dependency" USING btree ("snapshot_id","target_path");--> statement-breakpoint
CREATE INDEX "code_dependency_org_repo_idx" ON "code_dependency" USING btree ("org_id","repo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "git_commit_file_repo_commit_path_uidx" ON "git_commit_file" USING btree ("repo_id","commit_sha","path");--> statement-breakpoint
CREATE INDEX "git_commit_file_repo_path_authored_idx" ON "git_commit_file" USING btree ("repo_id","path","authored_at");--> statement-breakpoint
CREATE INDEX "git_commit_file_org_repo_idx" ON "git_commit_file" USING btree ("org_id","repo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "code_coupling_snapshot_pair_uidx" ON "code_coupling" USING btree ("snapshot_id","path_a","path_b");--> statement-breakpoint
CREATE INDEX "code_coupling_org_repo_idx" ON "code_coupling" USING btree ("org_id","repo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pull_request_file_pr_head_path_uidx" ON "pull_request_file" USING btree ("pull_request_id","head_sha","path");--> statement-breakpoint
CREATE INDEX "pull_request_file_org_repo_idx" ON "pull_request_file" USING btree ("org_id","repo_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pull_request_impact_pr_head_uidx" ON "pull_request_impact" USING btree ("pull_request_id","head_sha");--> statement-breakpoint
CREATE INDEX "pull_request_impact_org_repo_idx" ON "pull_request_impact" USING btree ("org_id","repo_id");--> statement-breakpoint
CREATE INDEX "pull_request_impact_status_idx" ON "pull_request_impact" USING btree ("org_id","status");--> statement-breakpoint
alter table "code_snapshot" enable row level security;--> statement-breakpoint
alter table "code_blob_analysis" enable row level security;--> statement-breakpoint
alter table "code_file_metric" enable row level security;--> statement-breakpoint
alter table "code_dependency" enable row level security;--> statement-breakpoint
alter table "git_commit_file" enable row level security;--> statement-breakpoint
alter table "code_coupling" enable row level security;--> statement-breakpoint
alter table "pull_request_file" enable row level security;--> statement-breakpoint
alter table "pull_request_impact" enable row level security;--> statement-breakpoint
do $$ begin
  create policy code_snapshot_org_isolation on "code_snapshot"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy code_blob_analysis_org_isolation on "code_blob_analysis"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy code_file_metric_org_isolation on "code_file_metric"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy code_dependency_org_isolation on "code_dependency"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy git_commit_file_org_isolation on "git_commit_file"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy code_coupling_org_isolation on "code_coupling"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy pull_request_file_org_isolation on "pull_request_file"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
do $$ begin
  create policy pull_request_impact_org_isolation on "pull_request_impact"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on
  "code_snapshot",
  "code_blob_analysis",
  "code_file_metric",
  "code_dependency",
  "git_commit_file",
  "code_coupling",
  "pull_request_file",
  "pull_request_impact"
to gitzmo_app;--> statement-breakpoint
alter table "code_snapshot" force row level security;--> statement-breakpoint
alter table "code_blob_analysis" force row level security;--> statement-breakpoint
alter table "code_file_metric" force row level security;--> statement-breakpoint
alter table "code_dependency" force row level security;--> statement-breakpoint
alter table "git_commit_file" force row level security;--> statement-breakpoint
alter table "code_coupling" force row level security;--> statement-breakpoint
alter table "pull_request_file" force row level security;--> statement-breakpoint
alter table "pull_request_impact" force row level security;
