import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { FEATURE_IDS, type FeatureId, getFeature } from "./manifest";
import { assertAvailable, type ResolveResult, resolveFeatures } from "./resolve";

export const FEATURES_FILE_NAME = "gitzmo.features.json";
export const FEATURES_ENV_VAR = "GITZMO_FEATURES";

export type FeaturesFile = {
  version: 1;
  selected: FeatureId[];
  enabled: FeatureId[];
  updatedAt: string;
};

export type LoadFeaturesOptions = {
  /** Repository root that contains gitzmo.features.json. */
  rootDir: string;
  /** Optional override of process.env for tests. */
  env?: NodeJS.Dict<string>;
};

export function featuresFilePath(rootDir: string) {
  return path.join(rootDir, FEATURES_FILE_NAME);
}

export function parseFeatureList(raw: string): FeatureId[] {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "none") return [];
  if (trimmed === "all") {
    return FEATURE_IDS.filter((id) => getFeature(id).available);
  }
  return trimmed
    .split(/[,\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      if (!FEATURE_IDS.includes(part as FeatureId)) {
        throw new Error(`Unknown feature "${part}"`);
      }
      return part as FeatureId;
    });
}

/**
 * Resolve the active feature set.
 * `GITZMO_FEATURES` overrides the on-disk file when set (including empty / "none").
 */
export function loadFeatures(options: LoadFeaturesOptions): ResolveResult & {
  source: "env" | "file" | "default";
  filePath: string;
} {
  const env = options.env ?? process.env;
  const filePath = featuresFilePath(options.rootDir);
  const envRaw = env[FEATURES_ENV_VAR];

  if (envRaw !== undefined) {
    const selected = parseFeatureList(envRaw);
    assertAvailable(selected);
    return { ...resolveFeatures(selected), source: "env", filePath };
  }

  if (existsSync(filePath)) {
    const file = readFeaturesFile(filePath);
    assertAvailable(file.selected);
    return { ...resolveFeatures(file.selected), source: "file", filePath };
  }

  // Default: enable all available Phase 1 features for a useful out-of-box experience.
  const selected = FEATURE_IDS.filter((id) => getFeature(id).available);
  return { ...resolveFeatures(selected), source: "default", filePath };
}

export function readFeaturesFile(filePath: string): FeaturesFile {
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as FeaturesFile;
  if (raw.version !== 1 || !Array.isArray(raw.selected)) {
    throw new Error(`Invalid ${FEATURES_FILE_NAME}: expected version 1 with a selected array`);
  }
  for (const id of raw.selected) {
    if (!FEATURE_IDS.includes(id)) {
      throw new Error(`Unknown feature "${id}" in ${FEATURES_FILE_NAME}`);
    }
  }
  return raw;
}

export function writeFeaturesFile(rootDir: string, selected: readonly FeatureId[]): FeaturesFile {
  assertAvailable(selected);
  const resolved = resolveFeatures(selected);
  const file: FeaturesFile = {
    version: 1,
    selected: resolved.selected,
    enabled: resolved.enabled,
    updatedAt: new Date().toISOString(),
  };
  const filePath = featuresFilePath(rootDir);
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(file, null, 2)}\n`, "utf8");
  return file;
}

export function isFeatureEnabled(enabled: readonly FeatureId[], id: FeatureId): boolean {
  return enabled.includes(id);
}
