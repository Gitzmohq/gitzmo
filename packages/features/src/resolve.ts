import { type FeatureDefinition, type FeatureId, getFeature } from "./manifest";

export type ResolveResult = {
  /** Final enabled set including auto-included dependencies. */
  enabled: FeatureId[];
  /** Features the user selected explicitly. */
  selected: FeatureId[];
  /** Dependencies that were pulled in automatically. */
  autoIncluded: FeatureId[];
};

/**
 * Expand a feature selection with transitive dependencies.
 * Dependencies are inserted before their dependents (topological order).
 */
export function resolveFeatures(selected: readonly FeatureId[]): ResolveResult {
  const selectedUnique = unique(selected);
  const enabledSet = new Set<FeatureId>();
  const visiting = new Set<FeatureId>();

  function visit(id: FeatureId) {
    if (enabledSet.has(id)) return;
    if (visiting.has(id)) {
      throw new Error(`Circular feature dependency involving ${id}`);
    }
    visiting.add(id);
    const feature = getFeature(id);
    for (const dep of feature.dependsOn) {
      visit(dep);
    }
    visiting.delete(id);
    enabledSet.add(id);
  }

  for (const id of selectedUnique) {
    visit(id);
  }

  const enabled = topologicalSort([...enabledSet]);
  const selectedSet = new Set(selectedUnique);
  const autoIncluded = enabled.filter((id) => !selectedSet.has(id));

  return {
    enabled,
    selected: selectedUnique,
    autoIncluded,
  };
}

export function assertAvailable(ids: readonly FeatureId[]): void {
  for (const id of ids) {
    const feature = getFeature(id);
    if (!feature.available) {
      throw new Error(
        `Feature "${id}" is not available yet. Remove it from your selection or wait for a later release.`,
      );
    }
  }
}

export function collectJobs(enabled: readonly FeatureId[]): string[] {
  const jobs: string[] = [];
  for (const id of enabled) {
    jobs.push(...getFeature(id).jobs);
  }
  return unique(jobs);
}

export function collectNav(enabled: readonly FeatureId[]) {
  return enabled.flatMap((id) => getFeature(id).nav);
}

export function collectRepoTabs(enabled: readonly FeatureId[]) {
  return enabled.flatMap((id) => getFeature(id).repoTabs);
}

export function collectOverviewWidgets(enabled: readonly FeatureId[]) {
  return enabled.flatMap((id) => getFeature(id).overviewWidgets);
}

export function collectPackages(enabled: readonly FeatureId[]): string[] {
  const packages: string[] = [];
  for (const id of enabled) {
    const pkg = getFeature(id).packageName;
    if (pkg) packages.push(pkg);
  }
  return unique(packages);
}

function topologicalSort(ids: FeatureId[]): FeatureId[] {
  const remaining = new Set(ids);
  const result: FeatureId[] = [];

  while (remaining.size > 0) {
    let progressed = false;
    for (const id of [...remaining]) {
      const feature: FeatureDefinition = getFeature(id);
      const depsReady = feature.dependsOn.every((dep) => !remaining.has(dep));
      if (depsReady) {
        result.push(id);
        remaining.delete(id);
        progressed = true;
      }
    }
    if (!progressed) {
      throw new Error(`Circular feature dependency among: ${[...remaining].join(", ")}`);
    }
  }

  return result;
}

function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}
