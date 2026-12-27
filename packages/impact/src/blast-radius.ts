export type DependencyEdge = {
  sourcePath: string;
  targetPath: string;
  typeOnly?: boolean;
};

export type OwnershipEntry = {
  login: string;
  commits: number;
};

export type BlastRadiusInput = {
  changedPaths: string[];
  edges: DependencyEdge[];
  baseEdges?: DependencyEdge[];
  headEdges?: DependencyEdge[];
  ownership?: Map<string, OwnershipEntry[]>;
  testPathPatterns?: RegExp[];
};

export type SuggestedReviewer = {
  login: string;
  reason: string;
  score: number;
};

export type BlastRadiusResult = {
  hop1: string[];
  hop2: string[];
  newCycles: string[][];
  affectedTests: string[];
  suggestedReviewers: SuggestedReviewer[];
  riskLevel: "low" | "medium" | "high";
  summary: string;
};

const DEFAULT_TEST_PATTERNS = [/(?:^|\/)[^/]+\.(?:test|spec)\.[^/]+$/, /(?:^|\/)__tests__\//];

function uniqueSorted(paths: Iterable<string>): string[] {
  return [...new Set(paths)].filter(Boolean).sort((a, b) => a.localeCompare(b));
}

/** Reverse edges for blast radius: include type-only (types break dependents too). */
function buildReverseAdjacency(edges: DependencyEdge[]): Map<string, Set<string>> {
  const rev = new Map<string, Set<string>>();
  const touch = (key: string) => {
    if (!rev.has(key)) rev.set(key, new Set());
    return rev.get(key)!;
  };
  for (const edge of edges) {
    if (!edge.sourcePath || !edge.targetPath) continue;
    touch(edge.targetPath).add(edge.sourcePath);
    touch(edge.sourcePath);
    touch(edge.targetPath);
  }
  return rev;
}

/** Runtime adjacency for cycle detection: exclude type-only edges. */
function forwardAdjacency(edges: DependencyEdge[]): Map<string, Set<string>> {
  const adj = new Map<string, Set<string>>();
  const touch = (key: string) => {
    if (!adj.has(key)) adj.set(key, new Set());
    return adj.get(key)!;
  };
  for (const edge of edges) {
    if (!edge.sourcePath || !edge.targetPath) continue;
    if (edge.typeOnly) continue;
    touch(edge.sourcePath).add(edge.targetPath);
    touch(edge.sourcePath);
    touch(edge.targetPath);
  }
  return adj;
}

function collectHops(
  changed: Set<string>,
  rev: Map<string, Set<string>>,
): { hop1: string[]; hop2: string[] } {
  const hop1Set = new Set<string>();
  for (const path of changed) {
    for (const dependent of rev.get(path) ?? []) {
      if (!changed.has(dependent)) hop1Set.add(dependent);
    }
  }
  const hop2Set = new Set<string>();
  for (const path of hop1Set) {
    for (const dependent of rev.get(path) ?? []) {
      if (!changed.has(dependent) && !hop1Set.has(dependent)) hop2Set.add(dependent);
    }
  }
  return { hop1: uniqueSorted(hop1Set), hop2: uniqueSorted(hop2Set) };
}

function tarjanScc(adj: Map<string, Set<string>>, nodes: Set<string>): string[][] {
  let index = 0;
  const stack: string[] = [];
  const onStack = new Set<string>();
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const sccs: string[][] = [];

  const strongConnect = (v: string) => {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const component: string[] = [];
      let w: string | undefined;
      do {
        w = stack.pop();
        if (w) {
          onStack.delete(w);
          component.push(w);
        }
      } while (w && w !== v);
      if (component.length > 1) {
        component.sort((a, b) => a.localeCompare(b));
        sccs.push(component);
      }
    }
  };

  for (const node of [...nodes].sort((a, b) => a.localeCompare(b))) {
    if (!indices.has(node)) strongConnect(node);
  }
  return sccs;
}

function cycleKey(cycle: string[]): string {
  if (cycle.length === 0) return "";
  const sorted = [...cycle].sort((a, b) => a.localeCompare(b));
  return sorted.join("\0");
}

function findNewCycles(
  baseEdges: DependencyEdge[] | undefined,
  headEdges: DependencyEdge[] | undefined,
  unionEdges: DependencyEdge[],
  focusPaths: Set<string>,
): string[][] {
  const head = headEdges ?? unionEdges;
  const base = baseEdges ?? [];
  const headAdj = forwardAdjacency(head);
  const baseAdj = forwardAdjacency(base);
  const headNodes = new Set<string>([...headAdj.keys()]);
  for (const edge of head) {
    headNodes.add(edge.sourcePath);
    headNodes.add(edge.targetPath);
  }
  const baseNodes = new Set<string>([...baseAdj.keys()]);
  for (const edge of base) {
    baseNodes.add(edge.sourcePath);
    baseNodes.add(edge.targetPath);
  }

  const headSccs = tarjanScc(headAdj, headNodes);
  const baseSccs = tarjanScc(baseAdj, baseNodes);
  const baseKeys = new Set(baseSccs.map(cycleKey));

  const fresh: string[][] = [];
  for (const component of headSccs) {
    const key = cycleKey(component);
    if (baseKeys.has(key)) continue;
    const touchesFocus = component.some((p) => focusPaths.has(p));
    if (!touchesFocus) continue;
    fresh.push(component);
  }
  fresh.sort((a, b) => cycleKey(a).localeCompare(cycleKey(b)));
  return fresh;
}

function moduleStem(path: string): string {
  const base = path.split("/").pop() ?? path;
  return base.replace(/\.[^.]+$/, "");
}

function isTestPath(path: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => re.test(path));
}

function relatedTestPaths(
  changedPaths: string[],
  allPaths: Set<string>,
  patterns: RegExp[],
): string[] {
  const tests = new Set<string>();
  for (const path of allPaths) {
    if (isTestPath(path, patterns)) tests.add(path);
  }
  const out = new Set<string>();
  for (const changed of changedPaths) {
    const stem = moduleStem(changed);
    const dir = changed.includes("/") ? changed.slice(0, changed.lastIndexOf("/")) : "";
    for (const testPath of tests) {
      if (testPath.includes(stem) && (dir === "" || testPath.startsWith(dir))) {
        out.add(testPath);
      }
    }
  }
  return uniqueSorted(out);
}

function affectedTestFiles(
  changed: Set<string>,
  unionEdges: DependencyEdge[],
  patterns: RegExp[],
): string[] {
  const allPaths = new Set<string>();
  for (const edge of unionEdges) {
    allPaths.add(edge.sourcePath);
    allPaths.add(edge.targetPath);
  }

  const direct = new Set<string>();
  for (const edge of unionEdges) {
    if (!changed.has(edge.targetPath)) continue;
    if (isTestPath(edge.sourcePath, patterns)) direct.add(edge.sourcePath);
  }

  for (const path of relatedTestPaths([...changed], allPaths, patterns)) {
    direct.add(path);
  }

  return uniqueSorted(direct);
}

function suggestReviewers(
  paths: string[],
  ownership: Map<string, OwnershipEntry[]> | undefined,
): SuggestedReviewer[] {
  if (!ownership) return [];
  const scores = new Map<string, { score: number; paths: Set<string> }>();
  for (const path of paths) {
    for (const entry of ownership.get(path) ?? []) {
      const row = scores.get(entry.login) ?? { score: 0, paths: new Set<string>() };
      row.score += entry.commits;
      row.paths.add(path);
      scores.set(entry.login, row);
    }
  }
  return [...scores.entries()]
    .map(([login, row]) => ({
      login,
      score: row.score,
      reason: `Frequent contributor to ${[...row.paths].sort().slice(0, 3).join(", ")}`,
    }))
    .sort((a, b) => b.score - a.score || a.login.localeCompare(b.login))
    .slice(0, 5);
}

function computeRisk(input: {
  changedCount: number;
  hop1: string[];
  hop2: string[];
  newCycles: string[][];
  affectedTests: string[];
}): "low" | "medium" | "high" {
  let score = 0;
  score += Math.min(input.changedCount, 10);
  score += input.hop1.length * 2;
  score += input.hop2.length;
  score += input.newCycles.length * 5;
  score += input.affectedTests.length;
  if (score >= 25 || (input.newCycles.length > 0 && input.hop1.length >= 5)) return "high";
  if (score >= 10) return "medium";
  return "low";
}

function buildSummary(result: Omit<BlastRadiusResult, "summary">, changedCount: number): string {
  const parts: string[] = [];
  parts.push(
    `Touches ${changedCount} changed file${changedCount === 1 ? "" : "s"} with ${result.hop1.length} direct dependent${result.hop1.length === 1 ? "" : "s"} and ${result.hop2.length} second-hop dependent${result.hop2.length === 1 ? "" : "s"}.`,
  );
  if (result.newCycles.length > 0) {
    parts.push(
      `Introduces ${result.newCycles.length} new dependency cycle${result.newCycles.length === 1 ? "" : "s"} involving the changed area.`,
    );
  }
  if (result.affectedTests.length > 0) {
    parts.push(
      `${result.affectedTests.length} test file${result.affectedTests.length === 1 ? "" : "s"} may need to run.`,
    );
  }
  parts.push(`Overall risk: ${result.riskLevel}.`);
  return parts.join(" ");
}

export function computeBlastRadius(input: BlastRadiusInput): BlastRadiusResult {
  const changed = uniqueSorted(input.changedPaths);
  const changedSet = new Set(changed);
  const testPatterns = input.testPathPatterns ?? DEFAULT_TEST_PATTERNS;

  const rev = buildReverseAdjacency(input.edges);
  const { hop1, hop2 } = collectHops(changedSet, rev);

  const focus = new Set([...changedSet, ...hop1, ...hop2]);
  const newCycles = findNewCycles(input.baseEdges, input.headEdges, input.edges, focus);

  const affectedTests = affectedTestFiles(changedSet, input.edges, testPatterns);

  const reviewerPaths = uniqueSorted([...changed, ...hop1]);
  const suggestedReviewers = suggestReviewers(reviewerPaths, input.ownership);

  const riskLevel = computeRisk({
    changedCount: changed.length,
    hop1,
    hop2,
    newCycles,
    affectedTests,
  });

  const partial: Omit<BlastRadiusResult, "summary"> = {
    hop1,
    hop2,
    newCycles,
    affectedTests,
    suggestedReviewers,
    riskLevel,
  };

  return {
    ...partial,
    summary: buildSummary(partial, changed.length),
  };
}
