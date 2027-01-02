export type CityFileMetric = {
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
};

export type CitySnapshotMeta = {
  id: string;
  commitSha: string;
  status?: string;
  indexedAt: string | null;
  fileCount: number;
  dependencyCount: number;
  cycleCount: number;
  healthGrade: string | null;
};

export type HeightBy = "loc" | "complexity" | "churn";
export type FootprintBy = "loc" | "fanIn" | "fanOut";
export type ColorBy = "churn" | "complexity" | "authors" | "risk";

export type CityBuilding = {
  path: string;
  directory: string;
  language: string | null;
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
  colorValue: number;
  loc: number;
  complexity: number;
  churn: number;
  authors: number;
  fanIn: number;
  fanOut: number;
  risk: number;
  deltaLoc: number | null;
};

export type CityDistrict = {
  path: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  level: number;
  buildingCount: number;
};

export type CityLayout = {
  width: number;
  depth: number;
  buildings: CityBuilding[];
  districts: CityDistrict[];
};

export type CityDelta = {
  path: string;
  previousLoc: number;
  nextLoc: number;
  deltaLoc: number;
};
