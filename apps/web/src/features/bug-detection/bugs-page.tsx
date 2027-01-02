import { Panel } from "@gitzmo/ui";
import type { ColumnDef } from "@tanstack/react-table";
import { type ReactNode, useMemo, useState, useTransition } from "react";
import { Badge } from "#/components/ui/badge";
import { DataTable } from "#/components/ui/data-table";
import { RelativeTime } from "#/components/ui/relative-time";
import type { BugView } from "#/lib/bugs.functions";

export type BugsPageStats = {
  openCritical: number;
  openHigh: number;
  confirmed: number;
  fixed: number;
  falsePositive: number;
  open: number;
  total: number;
  falsePositiveRate: number;
  byLanguage: Record<string, number>;
  byVerifier: Record<string, number>;
};

const AGENT_SNIPPET = `Read /llms.txt and install the gitzmo-bugs skill (npx skills add Gitzmohq/gitzmo --skill gitzmo-bugs -y).
Verify this repository for concrete, reproducible bugs. Derive rules only from docs, tests, or types.
Reproduce every trigger_trace before reporting. Keep security vulnerabilities private. Ask before editing code.`;

function severityVariant(severity: string): "danger" | "warning" | "secondary" | "outline" {
  if (severity === "critical") return "danger";
  if (severity === "high") return "warning";
  if (severity === "medium") return "secondary";
  return "outline";
}

export function LastBugScanLabel(props: { value: string | null | undefined; prefix?: string }) {
  const prefix = props.prefix ?? "Last bug scan";
  if (!props.value) {
    return <span className="muted tiny">{prefix}: Never scanned</span>;
  }
  return (
    <span className="muted tiny">
      {prefix} <RelativeTime value={props.value} />
    </span>
  );
}

export function BugsPage(props: {
  orgSlug: string;
  repoId: string;
  repoFullName: string | null;
  stats: BugsPageStats;
  bugs: BugView[];
  lastScanAt?: string | null;
  scanPending?: boolean;
  onScan: () => void;
  onStatus: (id: string, status: "confirmed" | "fixed" | "false_positive") => void;
  onSelect: (bug: BugView | null) => void;
  selected: BugView | null;
}) {
  const [copied, setCopied] = useState(false);
  const [filters, setFilters] = useState({
    language: "",
    severity: "",
    status: "",
    verifier: "",
  });

  const filtered = useMemo(() => {
    return props.bugs.filter((bug) => {
      if (filters.language && bug.language !== filters.language) return false;
      if (filters.severity && bug.severity !== filters.severity) return false;
      if (filters.status && bug.status !== filters.status) return false;
      if (filters.verifier && bug.verifier !== filters.verifier) return false;
      return true;
    });
  }, [filters, props.bugs]);

  const columns = useMemo<ColumnDef<BugView>[]>(
    () => [
      {
        accessorKey: "title",
        header: "Bug",
        cell: ({ row }) => (
          <button
            type="button"
            className="table-link text-left"
            onClick={() => props.onSelect(row.original)}
          >
            <span className="pr-title">{row.original.title}</span>
            <span className="muted tiny block">{row.original.slug}</span>
          </button>
        ),
        size: 320,
      },
      {
        accessorKey: "severity",
        header: "Severity",
        cell: ({ row }) => (
          <Badge variant={severityVariant(row.original.severity)}>{row.original.severity}</Badge>
        ),
      },
      {
        accessorKey: "language",
        header: "Lang",
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <Badge variant="outline">{row.original.status}</Badge>,
      },
      {
        accessorKey: "verifier",
        header: "Verifier",
      },
      {
        accessorKey: "confidence",
        header: "Conf.",
        cell: ({ row }) => `${row.original.confidence}%`,
      },
    ],
    [props],
  );

  const copySnippet = async () => {
    try {
      await navigator.clipboard.writeText(AGENT_SNIPPET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="grid gap-3 md:grid-cols-4">
        <Panel className="gitzmo-panel">
          <p className="muted tiny">Open critical / high</p>
          <p className="text-2xl font-semibold">
            {props.stats.openCritical} / {props.stats.openHigh}
          </p>
        </Panel>
        <Panel className="gitzmo-panel">
          <p className="muted tiny">Confirmed</p>
          <p className="text-2xl font-semibold">{props.stats.confirmed}</p>
        </Panel>
        <Panel className="gitzmo-panel">
          <p className="muted tiny">Fixed</p>
          <p className="text-2xl font-semibold">{props.stats.fixed}</p>
        </Panel>
        <Panel className="gitzmo-panel">
          <p className="muted tiny">False positive rate</p>
          <p className="text-2xl font-semibold">{props.stats.falsePositiveRate}%</p>
        </Panel>
      </div>

      <Panel className="gitzmo-panel settings-panel">
        <div className="panel-heading flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2>Bugs</h2>
            <p className="muted tiny">
              Evidence-gated findings for {props.repoFullName ?? "this repository"}. Breakdown by
              language:{" "}
              {Object.entries(props.stats.byLanguage)
                .map(([lang, count]) => `${lang} (${count})`)
                .join(", ") || "none yet"}
              . Verifiers:{" "}
              {Object.entries(props.stats.byVerifier)
                .map(([verifier, count]) => `${verifier} (${count})`)
                .join(", ") || "none yet"}
              .
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <LastBugScanLabel value={props.lastScanAt} />
            <button
              type="button"
              className="sdk-button"
              disabled={props.scanPending}
              onClick={props.onScan}
            >
              {props.scanPending ? "Queuing scan…" : "Run bug scan"}
            </button>
          </div>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {(["language", "severity", "status", "verifier"] as const).map((key) => (
            <label key={key} className="muted tiny flex items-center gap-1">
              {key}
              <select
                className="sdk-input"
                value={filters[key]}
                onChange={(event) => setFilters((prev) => ({ ...prev, [key]: event.target.value }))}
              >
                <option value="">all</option>
                {[...new Set(props.bugs.map((bug) => bug[key]))].sort().map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>

        <DataTable
          columns={columns}
          data={filtered}
          caption="Bug findings"
          emptyIllustration="bugs"
          emptyMessage="No bugs yet. Run a scan or report a verified finding via MCP."
        />
      </Panel>

      <Panel className="gitzmo-panel settings-panel">
        <div className="panel-heading">
          <h2>Agent / llms.txt</h2>
          <p className="muted tiny">
            Paste this prompt into Cursor, Claude Code, or Codex. Also open{" "}
            <a className="table-link" href="/llms.txt">
              /llms.txt
            </a>{" "}
            and{" "}
            <a className="table-link" href="/bugs.json">
              /bugs.json
            </a>
            .
          </p>
        </div>
        <pre className="gz-bug-code-block">{AGENT_SNIPPET}</pre>
        <button type="button" className="sdk-button secondary mt-3" onClick={copySnippet}>
          {copied ? "Copied" : "Copy agent prompt"}
        </button>
      </Panel>

      {props.selected ? (
        <BugDetailDrawer
          bug={props.selected}
          onClose={() => props.onSelect(null)}
          onStatus={props.onStatus}
        />
      ) : null}
    </div>
  );
}

function BugDetailDrawer(props: {
  bug: BugView;
  onClose: () => void;
  onStatus: (id: string, status: "confirmed" | "fixed" | "false_positive") => void;
}) {
  const [pending, startTransition] = useTransition();
  const bug = props.bug;

  return (
    <div className="gz-bug-drawer-root" role="dialog" aria-modal="true">
      <button
        type="button"
        className="gz-bug-drawer-backdrop"
        aria-label="Close"
        onClick={props.onClose}
      />
      <aside className="gz-bug-drawer-panel">
        <div className="gz-bug-drawer-header">
          <div>
            <p className="muted tiny">{bug.slug}</p>
            <h2 className="gz-bug-drawer-title">{bug.title}</h2>
          </div>
          <button type="button" className="sdk-button secondary" onClick={props.onClose}>
            Close
          </button>
        </div>
        <p className="gz-bug-drawer-summary">{bug.summary}</p>
        <p className="muted tiny gz-bug-drawer-meta">
          {bug.filePath}:{bug.startLine}-{bug.endLine} · {bug.language} · {bug.category} ·{" "}
          {bug.verifier} · confidence {bug.confidence}%
        </p>

        <Section title="Rule source">
          <p>{bug.ruleSource}</p>
        </Section>
        <Section title="Trigger trace">
          <pre className="gz-bug-code-block">{bug.triggerTrace}</pre>
        </Section>
        <Section title="Reproduction">
          <pre className="gz-bug-code-block">{bug.reproduction}</pre>
        </Section>
        {bug.suggestedPatch ? (
          <Section title="Suggested patch">
            <pre className="gz-bug-code-block">{bug.suggestedPatch}</pre>
          </Section>
        ) : null}

        <div className="gz-bug-drawer-actions">
          <button
            type="button"
            className="sdk-button"
            disabled={pending}
            onClick={() =>
              startTransition(() => {
                props.onStatus(bug.id, "confirmed");
              })
            }
          >
            Confirm
          </button>
          <button
            type="button"
            className="sdk-button"
            disabled={pending}
            onClick={() =>
              startTransition(() => {
                props.onStatus(bug.id, "fixed");
              })
            }
          >
            Mark fixed
          </button>
          <button
            type="button"
            className="sdk-button secondary"
            disabled={pending}
            onClick={() =>
              startTransition(() => {
                props.onStatus(bug.id, "false_positive");
              })
            }
          >
            False positive
          </button>
        </div>
      </aside>
    </div>
  );
}

function Section(props: { title: string; children: ReactNode }) {
  return (
    <section className="gz-bug-drawer-section">
      <h3 className="gz-bug-drawer-section-title">{props.title}</h3>
      <div>{props.children}</div>
    </section>
  );
}
