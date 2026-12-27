import type { HierarchyRectangularNode } from "d3-hierarchy";
import { hierarchy, treemap, treemapSquarify } from "d3-hierarchy";
import type {
  CityBuilding,
  CityDistrict,
  CityFileMetric,
  CityLayout,
  ColorBy,
  FootprintBy,
  HeightBy,
} from "./types";

function numeric(value: number | null | undefined, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function heightMetric(file: CityFileMetric, heightBy: HeightBy): number {
  if (heightBy === "complexity") return Math.max(1, numeric(file.cyclomaticComplexity, 1));
  if (heightBy === "churn") return Math.max(1, file.commits90d || 1);
  return Math.max(1, numeric(file.loc, 1));
}

export function footprintMetric(file: CityFileMetric, footprintBy: FootprintBy): number {
  if (footprintBy === "fanIn") return Math.max(1, file.fanIn || 1);
  if (footprintBy === "fanOut") return Math.max(1, file.fanOut || 1);
  return Math.max(1, numeric(file.loc, 1));
}

export function colorMetric(file: CityFileMetric, colorBy: ColorBy): number {
  if (colorBy === "complexity") return numeric(file.cyclomaticComplexity);
  if (colorBy === "authors") return file.authorCount;
  if (colorBy === "risk") {
    const complexity = numeric(file.cyclomaticComplexity);
    const churn = file.commits90d;
    const cycleBoost = file.cycleId != null ? 20 : 0;
    return complexity * 2 + churn + cycleBoost;
  }
  return file.commits90d;
}

type HierarchyDatum = {
  name: string;
  path: string;
  file?: CityFileMetric;
  children?: HierarchyDatum[];
};

function insertPath(root: HierarchyDatum, file: CityFileMetric) {
  const parts = file.path.split("/").filter(Boolean);
  let cursor = root;
  let prefix = "";
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]!;
    prefix = prefix ? `${prefix}/${part}` : part;
    const isLeaf = i === parts.length - 1;
    if (isLeaf) {
      cursor.children ??= [];
      cursor.children.push({ name: part, path: prefix, file });
      return;
    }
    cursor.children ??= [];
    let next = cursor.children.find((child) => child.name === part && !child.file);
    if (!next) {
      next = { name: part, path: prefix, children: [] };
      cursor.children.push(next);
    }
    cursor = next;
  }
}

export function buildCityLayout(options: {
  files: CityFileMetric[];
  heightBy?: HeightBy;
  footprintBy?: FootprintBy;
  colorBy?: ColorBy;
  worldSize?: number;
  previousLocByPath?: Map<string, number>;
}): CityLayout {
  const heightBy = options.heightBy ?? "loc";
  const footprintBy = options.footprintBy ?? "loc";
  const colorBy = options.colorBy ?? "churn";
  const worldSize = options.worldSize ?? 100;
  const previous = options.previousLocByPath ?? new Map<string, number>();

  const root: HierarchyDatum = { name: "repo", path: "", children: [] };
  for (const file of options.files) insertPath(root, file);

  const tree = hierarchy(root)
    .sum((node) => (node.file ? footprintMetric(node.file, footprintBy) : 0))
    .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));

  const layoutRoot = treemap<HierarchyDatum>()
    .tile(treemapSquarify)
    .size([worldSize, worldSize])
    .paddingInner(1.2)
    .paddingOuter(2)
    .round(false)(tree) as HierarchyRectangularNode<HierarchyDatum>;

  const buildings: CityBuilding[] = [];
  const districts: CityDistrict[] = [];

  layoutRoot.each((node) => {
    if (!node.data) return;
    const x0 = node.x0 ?? 0;
    const y0 = node.y0 ?? 0;
    const x1 = node.x1 ?? 0;
    const y1 = node.y1 ?? 0;
    const width = Math.max(0.2, x1 - x0);
    const depth = Math.max(0.2, y1 - y0);

    if (node.data.file) {
      const file = node.data.file;
      const loc = numeric(file.loc);
      const previousLoc = previous.has(file.path) ? (previous.get(file.path) ?? 0) : null;
      buildings.push({
        path: file.path,
        directory: file.directory,
        language: file.language,
        x: x0 + width / 2 - worldSize / 2,
        y: y0 + depth / 2 - worldSize / 2,
        width,
        depth,
        height: Math.max(1.5, Math.sqrt(heightMetric(file, heightBy)) * 2.4),
        colorValue: colorMetric(file, colorBy),
        loc,
        complexity: numeric(file.cyclomaticComplexity),
        churn: file.commits90d,
        authors: file.authorCount,
        fanIn: file.fanIn,
        fanOut: file.fanOut,
        risk: colorMetric(file, "risk"),
        deltaLoc: previousLoc == null ? null : loc - previousLoc,
      });
      return;
    }

    // Only top-level folder districts (depth === 1) so pads read clearly
    // beneath buildings instead of stacking into one solid slab.
    if (node.depth === 1 && node.children?.length) {
      districts.push({
        path: node.data.path || node.data.name,
        x: x0 + width / 2 - worldSize / 2,
        y: y0 + depth / 2 - worldSize / 2,
        width,
        depth,
        level: node.depth,
        buildingCount: node.leaves().filter((leaf) => leaf.data.file).length,
      });
    }
  });

  return { width: worldSize, depth: worldSize, buildings, districts };
}

export function colorForCityValue(value: number, max: number): string {
  const t = max <= 0 ? 0 : Math.min(1, Math.max(0, value / max));
  // Teal (calm) -> amber (busy) -> rust (hot)
  const r = Math.round(13 + t * (194 - 13));
  const g = Math.round(148 - t * (148 - 65));
  const b = Math.round(136 - t * (136 - 12));
  return `rgb(${r}, ${g}, ${b})`;
}
