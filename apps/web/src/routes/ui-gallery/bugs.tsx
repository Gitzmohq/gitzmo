import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { AppPageHeader } from "#/components/shell/app-page-header";
import { BugsPage } from "#/features/bug-detection/bugs-page";
import {
  previewBugStats,
  previewBugs,
  previewCriticalBug,
  previewLastBugScanAt,
} from "#/features/bug-detection/preview-seed";
import type { BugView } from "#/lib/bugs.functions";

export const Route = createFileRoute("/ui-gallery/bugs")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed:
      search.collapsed === true ||
      search.collapsed === 1 ||
      search.collapsed === "1" ||
      search.collapsed === "true",
    drawer:
      search.drawer === true ||
      search.drawer === 1 ||
      search.drawer === "1" ||
      search.drawer === "true",
  }),
  component: UiGalleryBugsPage,
});

function UiGalleryBugsPage() {
  const search = Route.useSearch();
  const [bugs, setBugs] = useState<BugView[]>(previewBugs);
  const [selected, setSelected] = useState<BugView | null>(
    search.drawer ? previewCriticalBug : null,
  );
  const [scanPending, setScanPending] = useState(false);

  const stats = useMemo(() => {
    const open = bugs.filter((bug) => bug.status === "open");
    const confirmed = bugs.filter((bug) => bug.status === "confirmed").length;
    const fixed = bugs.filter((bug) => bug.status === "fixed").length;
    const falsePositive = bugs.filter((bug) => bug.status === "false_positive").length;
    const withdrawn = bugs.filter((bug) => bug.status === "withdrawn").length;
    const decided = fixed + falsePositive + confirmed + withdrawn;
    return {
      ...previewBugStats,
      openCritical: open.filter((bug) => bug.severity === "critical").length,
      openHigh: open.filter((bug) => bug.severity === "high").length,
      confirmed,
      fixed,
      falsePositive,
      open: open.length,
      total: bugs.length,
      falsePositiveRate: decided > 0 ? Math.round((falsePositive / decided) * 1000) / 10 : 0,
    };
  }, [bugs]);

  return (
    <div className="page page-stack" data-preview="repo-bugs">
      <AppPageHeader
        title="acme/platform"
        description="Evidence-gated bug findings for this repository."
        breadcrumbs={[
          { label: "My Organization" },
          { label: "Repositories" },
          { label: "acme/platform" },
          { label: "Bugs" },
        ]}
        actions={
          <Link
            to="/ui-gallery/mcp-settings"
            search={{ collapsed: false }}
            className="sdk-button secondary"
          >
            Connections
          </Link>
        }
      />

      <nav className="gz-repo-tabs" aria-label="acme/platform sections">
        <span className="gz-repo-tab">Overview</span>
        <span className="gz-repo-tab">Analytics</span>
        <span className="gz-repo-tab">Map</span>
        <span className="gz-repo-tab">Modularity</span>
        <span className="gz-repo-tab">Code City</span>
        <span className="gz-repo-tab active">Bugs</span>
      </nav>

      <BugsPage
        orgSlug="acme"
        repoId="1"
        repoFullName="acme/platform"
        stats={stats}
        bugs={bugs}
        lastScanAt={previewLastBugScanAt}
        selected={selected}
        onSelect={setSelected}
        scanPending={scanPending}
        onScan={() => {
          setScanPending(true);
          window.setTimeout(() => setScanPending(false), 900);
        }}
        onStatus={(id, status) => {
          setBugs((prev) =>
            prev.map((bug) =>
              bug.id === id
                ? {
                    ...bug,
                    status,
                    updatedAt: new Date().toISOString(),
                    resolvedAt:
                      status === "fixed" || status === "false_positive"
                        ? new Date().toISOString()
                        : null,
                  }
                : bug,
            ),
          );
          setSelected((prev) =>
            prev && prev.id === id
              ? {
                  ...prev,
                  status,
                  updatedAt: new Date().toISOString(),
                  resolvedAt:
                    status === "fixed" || status === "false_positive"
                      ? new Date().toISOString()
                      : null,
                }
              : prev,
          );
        }}
      />
    </div>
  );
}
