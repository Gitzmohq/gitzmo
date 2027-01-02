CREATE TABLE "organization_logo" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data_base64" text NOT NULL,
	"byte_size" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "organization_logo" ADD CONSTRAINT "organization_logo_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
alter table "organization_logo" enable row level security;--> statement-breakpoint
do $$ begin
  create policy organization_logo_org_isolation on "organization_logo"
    using ("organization_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("organization_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;--> statement-breakpoint
grant select, insert, update, delete on
  "organization_logo"
to gitzmo_app;--> statement-breakpoint
alter table "organization_logo" force row level security;
