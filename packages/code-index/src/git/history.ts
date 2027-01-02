export type RawLogCommit = {
  sha: string;
  authorName: string | null;
  authorEmail: string | null;
  authoredAt: Date | null;
  files: RawLogFileChange[];
};

export type RawLogFileChange = {
  path: string;
  previousPath: string | null;
  changeType: string;
  oldMode: string | null;
  newMode: string | null;
};

export type ChurnMetrics = {
  commits30d: number;
  commits90d: number;
  commits365d: number;
  authorCount: number;
  topAuthors: Array<{ name: string; count: number }>;
};

export type HistoryMetrics = {
  churnByPath: Map<string, ChurnMetrics>;
  couplingPairs: Map<string, number>;
};

type MutableChurn = ChurnMetrics & { authors: Map<string, number> };

const MS_30D = 30 * 24 * 60 * 60 * 1000;
const MS_90D = 90 * 24 * 60 * 60 * 1000;
const MS_365D = 365 * 24 * 60 * 60 * 1000;

function pairingKey(a: string, b: string): string {
  return a < b ? `${a}\0${b}` : `${b}\0${a}`;
}

/**
 * Parses output of git log with --raw and a pretty format that prints:
 * COMMIT <sha>
 * AUTHOR <name>
 * EMAIL <email>
 * DATE <iso>
 * between commit blocks.
 */
export function parseRawLog(output: string): RawLogCommit[] {
  const commits: RawLogCommit[] = [];
  let current: RawLogCommit | null = null;

  for (const line of output.split("\n")) {
    if (line.startsWith("COMMIT ")) {
      if (current) commits.push(current);
      current = {
        sha: line.slice("COMMIT ".length).trim(),
        authorName: null,
        authorEmail: null,
        authoredAt: null,
        files: [],
      };
      continue;
    }
    if (!current) continue;

    if (line.startsWith("AUTHOR ")) {
      current.authorName = line.slice("AUTHOR ".length).trim();
      continue;
    }
    if (line.startsWith("EMAIL ")) {
      current.authorEmail = line.slice("EMAIL ".length).trim();
      continue;
    }
    if (line.startsWith("DATE ")) {
      const raw = line.slice("DATE ".length).trim();
      const parsed = raw ? new Date(raw) : null;
      current.authoredAt = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
      continue;
    }

    if (line.startsWith(":")) {
      const rawMatch = line.match(
        /^:(\d+)?\s+(\d+)?\s+([a-f0-9]+)?\s+([a-f0-9]+)?\s+(\w+)(?:\d+)?(?:\s+(.+))?$/,
      );
      if (!rawMatch) continue;
      const [, oldMode, newMode, , , status, rest] = rawMatch;
      let path = rest?.trim() ?? "";
      let previousPath: string | null = null;
      if (status?.startsWith("R") || status?.startsWith("C")) {
        const tab = path.indexOf("\t");
        if (tab >= 0) {
          previousPath = path.slice(0, tab);
          path = path.slice(tab + 1);
        }
      }
      if (path) {
        current.files.push({
          path,
          previousPath,
          changeType: status ?? "M",
          oldMode: oldMode ?? null,
          newMode: newMode ?? null,
        });
      }
    }
  }
  if (current) commits.push(current);
  return commits;
}

export function computeHistoryMetrics(
  commits: RawLogCommit[],
  referenceDate: Date = new Date(),
): HistoryMetrics {
  const churnByPath = new Map<string, MutableChurn>();
  const couplingPairs = new Map<string, number>();
  const now = referenceDate.getTime();

  const getChurn = (path: string): MutableChurn => {
    let row = churnByPath.get(path);
    if (!row) {
      row = {
        commits30d: 0,
        commits90d: 0,
        commits365d: 0,
        authorCount: 0,
        topAuthors: [],
        authors: new Map(),
      };
      churnByPath.set(path, row);
    }
    return row;
  };

  for (const commit of commits) {
    const authoredAt = commit.authoredAt?.getTime();
    if (authoredAt === undefined || authoredAt === null) continue;
    const age = now - authoredAt;
    const author = commit.authorName ?? commit.authorEmail ?? "unknown";

    const pathsInCommit = new Set<string>();
    for (const file of commit.files) {
      if (file.changeType === "D") continue;
      pathsInCommit.add(file.path);
      const churn = getChurn(file.path);
      if (age <= MS_30D) churn.commits30d += 1;
      if (age <= MS_90D) churn.commits90d += 1;
      if (age <= MS_365D) churn.commits365d += 1;
      churn.authors.set(author, (churn.authors.get(author) ?? 0) + 1);
    }

    const pathList = [...pathsInCommit];
    for (let i = 0; i < pathList.length; i++) {
      for (let j = i + 1; j < pathList.length; j++) {
        const a = pathList[i];
        const b = pathList[j];
        if (!a || !b) continue;
        const key = pairingKey(a, b);
        couplingPairs.set(key, (couplingPairs.get(key) ?? 0) + 1);
      }
    }
  }

  const publicChurn = new Map<string, ChurnMetrics>();
  for (const [path, churn] of churnByPath) {
    const topAuthors = [...churn.authors.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));
    publicChurn.set(path, {
      commits30d: churn.commits30d,
      commits90d: churn.commits90d,
      commits365d: churn.commits365d,
      authorCount: churn.authors.size,
      topAuthors,
    });
  }

  return { churnByPath: publicChurn, couplingPairs };
}

export const GIT_LOG_PRETTY_FORMAT = ["COMMIT %H", "AUTHOR %an", "EMAIL %ae", "DATE %aI"].join(
  "%n",
);

/**
 * History args that never need blob contents. `-M` rename detection reads older
 * blobs that a blobless clone does not have.
 */
export function historyLogArgs(commitSha: string): string[] {
  return [
    "log",
    "--first-parent",
    "--no-renames",
    "--raw",
    `--pretty=format:${GIT_LOG_PRETTY_FORMAT}`,
    commitSha,
  ];
}
