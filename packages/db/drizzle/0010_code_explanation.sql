CREATE TABLE "code_explanation" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"snapshot_id" text,
	"scope_type" text NOT NULL,
	"scope_path" text DEFAULT '' NOT NULL,
	"content_hash" text NOT NULL,
	"model_id" text NOT NULL,
	"prompt_version" text NOT NULL,
	"summary" text,
	"details_json" jsonb,
	"mermaid_diagram" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"status" text DEFAULT 'pending' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "code_explanation" ADD CONSTRAINT "code_explanation_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_explanation" ADD CONSTRAINT "code_explanation_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "code_explanation" ADD CONSTRAINT "code_explanation_snapshot_id_code_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."code_snapshot"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "code_explanation_cache_uidx" ON "code_explanation" USING btree ("org_id","repo_id","scope_type","scope_path","content_hash","model_id","prompt_version");--> statement-breakpoint
CREATE INDEX "code_explanation_org_repo_status_idx" ON "code_explanation" USING btree ("org_id","repo_id","status");--> statement-breakpoint
CREATE INDEX "code_explanation_org_created_idx" ON "code_explanation" USING btree ("org_id","created_at");--> statement-breakpoint
alter table "code_explanation" enable row level security;--> statement-breakpoint
do $$ begin
  create policy code_explanation_org_isolation on "code_explanation"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on "code_explanation" to gitzmo_app;--> statement-breakpoint
alter table "code_explanation" force row level security;
