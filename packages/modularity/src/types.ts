export type ModularityFileMetric = {
  path: string;
  directory: string;
  language: string | null;
  loc: number | null;
  cyclomaticComplexity: number | null;
  commits90d: number;
  authorCount: number;
  fanIn: number;
  fanOut: number;
  cycleId: number | null;
  clusterId: number | null;
};

export type ModularityEdge = {
  sourcePath: string;
  targetPath: string;
  typeOnly?: boolean;
};

export type ColorBy = "community" | "churn" | "complexity" | "language";
export type SizeBy = "loc" | "fanIn" | "complexity";

export type ModularityNode = {
  path: string;
  directory: string;
  language: string | null;
  loc: number;
  complexity: number;
  churn: number;
  fanIn: number;
  fanOut: number;
  community: number;
  inCycle: boolean;
  cycleId: number | null;
  sizeValue: number;
  colorKey: string;
};

export type ModularityGraphModel = {
  nodes: ModularityNode[];
  edges: Array<{ source: string; target: string; inCycle: boolean }>;
  communities: number[];
  cycleNodeCount: number;
};
