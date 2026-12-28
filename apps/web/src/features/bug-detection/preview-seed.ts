import type { BugView } from "#/lib/bugs.functions";
import type { BugsPageStats } from "./bugs-page";

const now = Date.now();

export const previewBugs: BugView[] = [
  {
    id: "bug_preview_race",
    slug: "wallet-lost-update-on-concurrent-deposit",
    title: "Lost update on concurrent deposit",
    summary: "Two clients read then write balance without locking, so one deposit is overwritten.",
    category: "race_condition",
    language: "typescript",
    severity: "critical",
    confidence: 92,
    filePath: "packages/wallet/src/balance.ts",
    startLine: 48,
    endLine: 67,
    ruleSource: "tests",
    triggerTrace:
      "1) Client A reads balance 100.\n2) Client B reads balance 100.\n3) A deposits 50 and writes 150.\n4) B deposits 20 and writes 120.\nExpected balance 170 after both deposits.",
    reproduction: "npx tla packages/wallet/models/balance.tla.ts",
    suggestedPatch:
      "diff --git a/packages/wallet/src/balance.ts b/packages/wallet/src/balance.ts\n@@\n- const next = current + amount;\n- await store.write(accountId, next);\n+ await store.compareAndSwap(accountId, current, current + amount);",
    status: "open",
    verifier: "tla-ts",
    commitSha: "a1b2c3d4e5f6789012345678abcdef01",
    branch: "main",
    createdAt: new Date(now - 1000 * 60 * 60 * 6).toISOString(),
    updatedAt: new Date(now - 1000 * 60 * 60 * 2).toISOString(),
    resolvedAt: null,
  },
  {
    id: "bug_preview_ruff",
    slug: "orders-mutable-default-shared-across-calls",
    title: "Mutable default list shared across OrderService calls",
    summary:
      "Default argument tags=[] is reused, so tags from earlier requests leak into later ones.",
    category: "logic_error",
    language: "python",
    severity: "high",
    confidence: 88,
    filePath: "services/orders/app.py",
    startLine: 112,
    endLine: 118,
    ruleSource: "docs",
    triggerTrace:
      "1) Call create_order(user=1, tags=['vip']).\n2) Call create_order(user=2) with no tags.\n3) Second order carries tags=['vip'] from the shared default list.",
    reproduction:
      "ruff check services/orders/app.py && pytest services/orders/tests/test_defaults.py -q",
    suggestedPatch:
      "Use tags: list[str] | None = None and initialize tags = list(tags or []) inside the function.",
    status: "open",
    verifier: "ruff",
    commitSha: "b2c3d4e5f6789012345678abcdef0123",
    branch: "main",
    createdAt: new Date(now - 1000 * 60 * 60 * 20).toISOString(),
    updatedAt: new Date(now - 1000 * 60 * 60 * 8).toISOString(),
    resolvedAt: null,
  },
  {
    id: "bug_preview_go",
    slug: "cache-unchecked-error-leaves-stale-entry",
    title: "Unchecked Redis Set error leaves stale cache entry",
    summary:
      "errcheck finds an ignored Set error after delete, so readers can still see the old value.",
    category: "logic_error",
    language: "go",
    severity: "high",
    confidence: 84,
    filePath: "internal/cache/session.go",
    startLine: 76,
    endLine: 88,
    ruleSource: "code_contract",
    triggerTrace:
      "1) InvalidateSession deletes key K.\n2) Set(K, payload) fails (network blip) and error is ignored.\n3) GetSession(K) still returns the previous payload.",
    reproduction: "golangci-lint run --disable-all -E errcheck ./internal/cache/...",
    suggestedPatch:
      "Return the Set error to the caller and skip marking the session invalidated on failure.",
    status: "confirmed",
    verifier: "golangci-lint",
    commitSha: "c3d4e5f6789012345678abcdef012345",
    branch: "main",
    createdAt: new Date(now - 1000 * 60 * 60 * 40).toISOString(),
    updatedAt: new Date(now - 1000 * 60 * 60 * 12).toISOString(),
    resolvedAt: null,
  },
  {
    id: "bug_preview_sql",
    slug: "reports-query-missing-org-rls-filter",
    title: "Reports query omits organization_id under FORCE RLS",
    summary:
      "ExportReports selects from report_row without org scoping, so gitzmo_app can return another tenant when app.org_id is unset.",
    category: "auth_rls",
    language: "sql",
    severity: "critical",
    confidence: 95,
    filePath: "packages/db/src/queries/reports.ts",
    startLine: 24,
    endLine: 41,
    ruleSource: "docs",
    triggerTrace:
      "1) Open withOrgRls for org A and insert two report rows.\n2) Call ExportReports outside withOrgRls (no app.org_id).\n3) Query returns org B rows that should be invisible to the caller.",
    reproduction:
      "pnpm --filter @gitzmo/db test -- reports.rls.test.ts\n-- or: SELECT * FROM report_row; as gitzmo_app without set_config('app.org_id', ...)",
    suggestedPatch:
      "Wrap the export in withOrgRls(db, orgId, ...) and add forOrg(reportRow, orgId) to the WHERE clause.",
    status: "open",
    verifier: "gitzmo-graph-ai",
    commitSha: "d4e5f6789012345678abcdef01234567",
    branch: "main",
    createdAt: new Date(now - 1000 * 60 * 60 * 3).toISOString(),
    updatedAt: new Date(now - 1000 * 60 * 30).toISOString(),
    resolvedAt: null,
  },
  {
    id: "bug_preview_fixed",
    slug: "auth-null-session-user-deref",
    title: "Null deref on optional session in /v1/me",
    summary: "Handler read session.user without a null check after optional auth middleware.",
    category: "null_deref",
    language: "typescript",
    severity: "medium",
    confidence: 80,
    filePath: "apps/api/src/handlers/me.ts",
    startLine: 18,
    endLine: 26,
    ruleSource: "types",
    triggerTrace:
      "1) Call GET /v1/me without a session cookie.\n2) Optional auth sets session to null.\n3) Access session.user.id throws before the 401 branch.",
    reproduction: "curl -i http://localhost:8787/v1/me",
    suggestedPatch: "Return 401 when session is null before reading user fields.",
    status: "fixed",
    verifier: "oxlint",
    commitSha: "e5f6789012345678abcdef0123456789",
    branch: "main",
    createdAt: new Date(now - 1000 * 60 * 60 * 96).toISOString(),
    updatedAt: new Date(now - 1000 * 60 * 60 * 24).toISOString(),
    resolvedAt: new Date(now - 1000 * 60 * 60 * 24).toISOString(),
  },
];

export const previewBugStats: BugsPageStats = {
  openCritical: 2,
  openHigh: 1,
  confirmed: 1,
  fixed: 1,
  falsePositive: 0,
  open: 3,
  total: previewBugs.length,
  falsePositiveRate: 0,
  byLanguage: {
    typescript: 2,
    python: 1,
    go: 1,
    sql: 1,
  },
  byVerifier: {
    "tla-ts": 1,
    ruff: 1,
    "golangci-lint": 1,
    "gitzmo-graph-ai": 1,
    oxlint: 1,
  },
};

/** Realistic last manual `code.bugscan` completion for gallery previews. */
export const previewLastBugScanAt = new Date(now - 1000 * 60 * 47).toISOString();

export const previewBugsOverviewData = {
  openCritical: previewBugStats.openCritical,
  openHigh: previewBugStats.openHigh,
  confirmed: previewBugStats.confirmed,
  fixed: previewBugStats.fixed,
  open: previewBugStats.open,
  total: previewBugStats.total,
  topLanguages: [
    { name: "typescript", count: 2 },
    { name: "python", count: 1 },
    { name: "go", count: 1 },
    { name: "sql", count: 1 },
  ],
  topVerifiers: [
    { name: "tla-ts", count: 1 },
    { name: "ruff", count: 1 },
    { name: "golangci-lint", count: 1 },
    { name: "gitzmo-graph-ai", count: 1 },
  ],
  lastScanAt: previewLastBugScanAt,
};

export const previewCriticalBug =
  previewBugs.find((bug) => bug.id === "bug_preview_race") ?? previewBugs[0] ?? null;
