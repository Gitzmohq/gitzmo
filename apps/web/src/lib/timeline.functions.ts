import {
  canExportTimeline,
  canViewTimeline,
  principalFromMembership,
  requireOrgPermission,
} from "@gitzmo/auth";
import { forOrg, withOrgRls } from "@gitzmo/db";
import { pullRequest, repo, user } from "@gitzmo/db/schema";
import { queryTimeline } from "@gitzmo/timeline";
import { toCsv, toMarkdown } from "@gitzmo/timeline/export";
import { type TimelineGroupBy, timelineGroupByValues } from "@gitzmo/timeline/query";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, eq, isNotNull } from "drizzle-orm";
import { getAuth, isAuthConfigured } from "./auth.server";
import { getDb } from "./db.server";

async function requireSessionMembership(orgId: string) {
  if (!isAuthConfigured()) throw new Error("Auth is not configured");
  const headers = getRequestHeaders();
  const session = await getAuth().api.getSession({ headers });
  if (!session) throw new Error("Unauthorized");
  await getAuth().api.setActiveOrganization({
    headers,
    body: { organizationId: orgId },
  });
  const org = await getAuth().api.getFullOrganization({ headers });
  if (!org || org.id !== orgId) throw new Error("Organization not found");
  const membership = org.members?.find(
    (member: { userId: string }) => member.userId === session.user.id,
  );
  if (!membership) throw new Error("Forbidden");
  return { session, org, membership, headers };
}

function parseGroupBy(value: string | undefined): TimelineGroupBy {
  if (value && (timelineGroupByValues as readonly string[]).includes(value)) {
    return value as TimelineGroupBy;
  }
  return "month";
}

export const getTimelinePage = createServerFn({ method: "GET" })
  .validator(
    (input: {
      orgId: string;
      repoId?: string;
      authorLogin?: string;
      label?: string;
      from?: string;
      to?: string;
      groupBy?: string;
      timeZone?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { membership, session } = await requireSessionMembership(data.orgId);
    if (!canViewTimeline(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "timeline", action: "view" },
      data.orgId,
    );

    const db = getDb();
    const timeZone = data.timeZone || "UTC";
    const groupBy = parseGroupBy(data.groupBy);

    // user is not org-scoped / RLS-backed; read outside withOrgRls.
    const userRows = await db
      .select({ githubLogin: user.githubLogin })
      .from(user)
      .where(eq(user.id, session.user.id))
      .limit(1);
    const githubLogin = userRows[0]?.githubLogin ?? null;

    // Default to the signed-in GitHub login when author is omitted.
    // `__all__` (or empty) means show every author.
    const authorLogin =
      data.authorLogin === undefined
        ? (githubLogin ?? undefined)
        : data.authorLogin === "__all__" || data.authorLogin === ""
          ? undefined
          : data.authorLogin;

    const result = await queryTimeline(db, {
      orgId: data.orgId,
      repoId: data.repoId,
      authorLogin,
      label: data.label,
      from: data.from,
      to: data.to,
      groupBy,
      timeZone,
    });

    const { authorOptions, repoOptions, labelOptions } = await withOrgRls(
      db,
      data.orgId,
      async (tx) => {
        const [authors, repos, labelRows] = await Promise.all([
          tx
            .selectDistinct({ authorLogin: pullRequest.authorLogin })
            .from(pullRequest)
            .where(and(forOrg(pullRequest, data.orgId), isNotNull(pullRequest.mergedAt))),
          tx
            .select({ id: repo.id, fullName: repo.fullName })
            .from(repo)
            .where(forOrg(repo, data.orgId)),
          tx
            .select({ labelsJson: pullRequest.labelsJson })
            .from(pullRequest)
            .where(and(forOrg(pullRequest, data.orgId), isNotNull(pullRequest.mergedAt)))
            .limit(500),
        ]);
        const labels = new Set<string>();
        for (const row of labelRows) {
          try {
            const parsed = JSON.parse(row.labelsJson ?? "[]") as unknown;
            if (Array.isArray(parsed)) {
              for (const label of parsed) {
                if (typeof label === "string" && label) labels.add(label);
              }
            }
          } catch {
            // ignore malformed label payloads
          }
        }
        return {
          authorOptions: authors
            .map((row) => row.authorLogin)
            .filter((value): value is string => Boolean(value))
            .sort((a, b) => a.localeCompare(b)),
          repoOptions: repos.map((row) => ({ id: row.id, fullName: row.fullName })),
          labelOptions: [...labels].sort((a, b) => a.localeCompare(b)),
        };
      },
    );

    return {
      groups: result.groups,
      summary: result.summary,
      filters: {
        authorLogin,
        repoId: data.repoId,
        label: data.label,
        from: data.from,
        to: data.to,
        groupBy,
      },
      authorOptions,
      repoOptions,
      labelOptions,
      currentUserGithubLogin: githubLogin,
      canExport: canExportTimeline(membership.role),
    };
  });

export const exportTimeline = createServerFn({ method: "GET" })
  .validator(
    (input: {
      orgId: string;
      format: "markdown" | "csv";
      repoId?: string;
      authorLogin?: string;
      label?: string;
      from?: string;
      to?: string;
      groupBy?: string;
      timeZone?: string;
    }) => input,
  )
  .handler(async ({ data }) => {
    const { membership, session } = await requireSessionMembership(data.orgId);
    if (!canExportTimeline(membership.role)) throw new Error("Forbidden");
    requireOrgPermission(
      principalFromMembership({
        userId: session.user.id,
        orgId: data.orgId,
        role: membership.role,
      }),
      { resource: "timeline", action: "export" },
      data.orgId,
    );

    const db = getDb();
    const result = await queryTimeline(db, {
      orgId: data.orgId,
      repoId: data.repoId,
      authorLogin: data.authorLogin,
      label: data.label,
      from: data.from,
      to: data.to,
      groupBy: parseGroupBy(data.groupBy),
      timeZone: data.timeZone || "UTC",
    });

    // Export stays inside the same RLS-scoped query path used by the page.
    if (data.format === "csv") {
      return { content: toCsv(result.groups), mime: "text/csv", extension: "csv" };
    }
    return {
      content: toMarkdown(result.groups, result.summary),
      mime: "text/markdown",
      extension: "md",
    };
  });
