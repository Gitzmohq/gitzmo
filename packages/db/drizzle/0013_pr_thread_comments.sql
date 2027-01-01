CREATE TABLE "pr_thread_comment" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"repo_id" text NOT NULL,
	"pull_request_id" text NOT NULL,
	"parent_id" text,
	"author_user_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pr_thread_mention" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"comment_id" text NOT NULL,
	"mentioned_user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"user_id" text NOT NULL,
	"actor_user_id" text,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"href" text,
	"pull_request_id" text,
	"comment_id" text,
	"read_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pr_thread_comment" ADD CONSTRAINT "pr_thread_comment_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_thread_comment" ADD CONSTRAINT "pr_thread_comment_repo_id_repo_id_fk" FOREIGN KEY ("repo_id") REFERENCES "public"."repo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_thread_comment" ADD CONSTRAINT "pr_thread_comment_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_thread_comment" ADD CONSTRAINT "pr_thread_comment_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_thread_comment" ADD CONSTRAINT "pr_thread_comment_parent_id_pr_thread_comment_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."pr_thread_comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_thread_mention" ADD CONSTRAINT "pr_thread_mention_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_thread_mention" ADD CONSTRAINT "pr_thread_mention_comment_id_pr_thread_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."pr_thread_comment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pr_thread_mention" ADD CONSTRAINT "pr_thread_mention_mentioned_user_id_user_id_fk" FOREIGN KEY ("mentioned_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_pull_request_id_pull_request_id_fk" FOREIGN KEY ("pull_request_id") REFERENCES "public"."pull_request"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_comment_id_pr_thread_comment_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."pr_thread_comment"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pr_thread_comment_org_pr_created_idx" ON "pr_thread_comment" USING btree ("org_id","pull_request_id","created_at");--> statement-breakpoint
CREATE INDEX "pr_thread_comment_org_parent_idx" ON "pr_thread_comment" USING btree ("org_id","parent_id");--> statement-breakpoint
CREATE INDEX "pr_thread_comment_org_author_idx" ON "pr_thread_comment" USING btree ("org_id","author_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "pr_thread_mention_comment_user_uidx" ON "pr_thread_mention" USING btree ("comment_id","mentioned_user_id");--> statement-breakpoint
CREATE INDEX "pr_thread_mention_org_user_idx" ON "pr_thread_mention" USING btree ("org_id","mentioned_user_id");--> statement-breakpoint
CREATE INDEX "notification_org_user_created_idx" ON "notification" USING btree ("org_id","user_id","created_at");--> statement-breakpoint
CREATE INDEX "notification_org_user_unread_idx" ON "notification" USING btree ("org_id","user_id","read_at");--> statement-breakpoint
alter table "pr_thread_comment" enable row level security;--> statement-breakpoint
do $$ begin
  create policy pr_thread_comment_org_isolation on "pr_thread_comment"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on "pr_thread_comment" to gitzmo_app;--> statement-breakpoint
alter table "pr_thread_comment" force row level security;--> statement-breakpoint
alter table "pr_thread_mention" enable row level security;--> statement-breakpoint
do $$ begin
  create policy pr_thread_mention_org_isolation on "pr_thread_mention"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on "pr_thread_mention" to gitzmo_app;--> statement-breakpoint
alter table "pr_thread_mention" force row level security;--> statement-breakpoint
alter table "notification" enable row level security;--> statement-breakpoint
do $$ begin
  create policy notification_org_isolation on "notification"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on "notification" to gitzmo_app;--> statement-breakpoint
alter table "notification" force row level security;
