import type { CityDelta, CityFileMetric } from "./types";

function locOf(file: CityFileMetric): number {
  return typeof file.loc === "number" && Number.isFinite(file.loc) ? file.loc : 0;
}

export function computeCityDeltas(previous: CityFileMetric[], next: CityFileMetric[]): CityDelta[] {
  const prevMap = new Map(previous.map((file) => [file.path, locOf(file)]));
  const nextMap = new Map(next.map((file) => [file.path, locOf(file)]));
  const paths = new Set([...prevMap.keys(), ...nextMap.keys()]);
  const deltas: CityDelta[] = [];
  for (const path of paths) {
    const previousLoc = prevMap.get(path) ?? 0;
    const nextLoc = nextMap.get(path) ?? 0;
    const deltaLoc = nextLoc - previousLoc;
    if (deltaLoc === 0 && prevMap.has(path) && nextMap.has(path)) continue;
    deltas.push({ path, previousLoc, nextLoc, deltaLoc });
  }
  return deltas.sort((a, b) => Math.abs(b.deltaLoc) - Math.abs(a.deltaLoc));
}

export function summarizeCityDeltas(deltas: CityDelta[]): {
  grown: number;
  shrunk: number;
  added: number;
  removed: number;
  netLoc: number;
} {
  let grown = 0;
  let shrunk = 0;
  let added = 0;
  let removed = 0;
  let netLoc = 0;
  for (const delta of deltas) {
    netLoc += delta.deltaLoc;
    if (delta.previousLoc === 0 && delta.nextLoc > 0) added += 1;
    else if (delta.nextLoc === 0 && delta.previousLoc > 0) removed += 1;
    else if (delta.deltaLoc > 0) grown += 1;
    else if (delta.deltaLoc < 0) shrunk += 1;
  }
  return { grown, shrunk, added, removed, netLoc };
}
