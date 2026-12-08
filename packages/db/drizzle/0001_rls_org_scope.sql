-- Tenant isolation second wall (spec). App role should not bypass RLS.
-- Policies use current_setting('app.org_id', true) set via withOrgRls().
-- Table owners still bypass RLS until FORCE ROW LEVEL SECURITY + least-privilege role.

alter table "member" enable row level security;
alter table "invitation" enable row level security;
alter table "team" enable row level security;
alter table "team_member" enable row level security;
alter table "github_installation" enable row level security;
alter table "repo" enable row level security;
alter table "webhook_delivery" enable row level security;
alter table "audit_log" enable row level security;

do $$ begin
  create policy member_org_isolation on "member"
    using ("organization_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("organization_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy invitation_org_isolation on "invitation"
    using ("organization_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("organization_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy team_org_isolation on "team"
    using ("organization_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("organization_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy team_member_org_isolation on "team_member"
    using (
      exists (
        select 1 from "team" t
        where t.id = "team_member"."team_id"
          and t."organization_id" = nullif(current_setting('app.org_id', true), '')
      )
    )
    with check (
      exists (
        select 1 from "team" t
        where t.id = "team_member"."team_id"
          and t."organization_id" = nullif(current_setting('app.org_id', true), '')
      )
    );
exception when duplicate_object then null; end $$;

do $$ begin
  create policy github_installation_org_isolation on "github_installation"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy repo_org_isolation on "repo"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy webhook_delivery_org_isolation on "webhook_delivery"
    using ("org_id" is null or "org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" is null or "org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;

do $$ begin
  create policy audit_log_org_isolation on "audit_log"
    using ("org_id" = nullif(current_setting('app.org_id', true), ''))
    with check ("org_id" = nullif(current_setting('app.org_id', true), ''));
exception when duplicate_object then null; end $$;

-- Audit log is append-only for the app role (no update/delete).
revoke update, delete on "audit_log" from public;
