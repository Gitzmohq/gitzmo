CREATE TABLE "org_overview_preference" (
	"id" text PRIMARY KEY NOT NULL,
	"org_id" text NOT NULL,
	"user_id" text NOT NULL,
	"widgets_json" text DEFAULT '[]' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "org_overview_preference" ADD CONSTRAINT "org_overview_preference_org_id_organization_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "org_overview_preference" ADD CONSTRAINT "org_overview_preference_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "org_overview_preference_org_user_uidx" ON "org_overview_preference" USING btree ("org_id","user_id");--> statement-breakpoint
alter table "org_overview_preference" enable row level security;--> statement-breakpoint
do $$ begin
  create policy org_overview_preference_org_isolation on "org_overview_preference"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on
  "org_overview_preference"
to gitzmo_app;--> statement-breakpoint
alter table "org_overview_preference" force row level security;
