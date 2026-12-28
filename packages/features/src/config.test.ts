import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { applySelection, generateFeatureRegistries } from "./codegen";
import { loadFeatures, parseFeatureList, writeFeaturesFile } from "./config";

const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function tempRoot() {
  const dir = mkdtempSync(path.join(tmpdir(), "gitzmo-features-"));
  tempDirs.push(dir);
  return dir;
}

describe("parseFeatureList", () => {
  it("parses comma-separated ids", () => {
    expect(parseFeatureList("analytics,timeline")).toEqual(["analytics", "timeline"]);
  });

  it("supports all and none", () => {
    expect(parseFeatureList("none")).toEqual([]);
    expect(parseFeatureList("all")).toEqual([
      "analytics",
      "timeline",
      "code-index",
      "map",
      "impact",
      "modularity",
      "city",
      "explain",
      "bug-detection",
      "mcp",
    ]);
  });

  it("rejects unknown ids", () => {
    expect(() => parseFeatureList("nope")).toThrow(/Unknown feature/);
  });
});

describe("feature config + codegen", () => {
  it("writes gitzmo.features.json and generated registries", () => {
    const root = tempRoot();
    const web = path.join(root, "web-gen");
    const api = path.join(root, "api-gen");
    const worker = path.join(root, "worker-gen");

    const { resolved, files } = applySelection(["analytics"], {
      rootDir: root,
      webGeneratedDir: web,
      apiGeneratedDir: api,
      workerGeneratedDir: worker,
    });

    expect(resolved.enabled).toEqual(["analytics"]);
    expect(files).toHaveLength(4);

    const disk = JSON.parse(readFileSync(path.join(root, "gitzmo.features.json"), "utf8"));
    expect(disk.selected).toEqual(["analytics"]);
    expect(disk.enabled).toEqual(["analytics"]);

    const webRegistry = readFileSync(path.join(web, "features.ts"), "utf8");
    expect(webRegistry).toContain("hasAnalytics = true");
    expect(webRegistry).toContain("hasTimeline = false");
    expect(webRegistry).toContain('"pathSuffix": "/analytics"');
    expect(webRegistry).toContain("analytics-snapshot");
    expect(webRegistry).toContain("#/features/analytics/overview-widget");
    expect(webRegistry).not.toContain("loadData");
    expect(webRegistry).not.toContain("recently-shipped");
    expect(webRegistry).not.toContain("#/features/timeline/overview-widget");

    const overviewDataRegistry = readFileSync(path.join(web, "overview-widgets.server.ts"), "utf8");
    expect(overviewDataRegistry).toContain("overview-widget.server");
    expect(overviewDataRegistry).toContain("loadAnalyticsOverviewData");
    expect(overviewDataRegistry).not.toContain("recently-shipped");

    const workerRegistry = readFileSync(path.join(worker, "features.ts"), "utf8");
    expect(workerRegistry).toContain("analytics.backfill");
    expect(workerRegistry).toContain('import("@gitzmo/analytics/jobs")');
  });

  it("generates a null analytics loader when disabled", () => {
    const root = tempRoot();
    const worker = path.join(root, "worker-gen");
    const web = path.join(root, "web-gen");
    writeFeaturesFile(root, []);
    const resolved = loadFeatures({ rootDir: root, env: {} });
    generateFeatureRegistries(resolved, {
      rootDir: root,
      workerGeneratedDir: worker,
      webGeneratedDir: web,
      apiGeneratedDir: path.join(root, "api-gen"),
    });
    const workerRegistry = readFileSync(path.join(worker, "features.ts"), "utf8");
    expect(workerRegistry).toContain("hasAnalytics = false");
    expect(workerRegistry).toContain("return null;");
    expect(workerRegistry).toContain('typeof import("@gitzmo/analytics/jobs") | null');

    const webRegistry = readFileSync(path.join(web, "features.ts"), "utf8");
    expect(webRegistry).toContain("overviewWidgets: readonly FeatureOverviewWidget[] = [");
    expect(webRegistry).not.toContain("analytics-snapshot");
    expect(webRegistry).not.toContain("recently-shipped");
    expect(webRegistry).not.toContain("overview-widget");

    const overviewDataRegistry = readFileSync(path.join(web, "overview-widgets.server.ts"), "utf8");
    expect(overviewDataRegistry).toContain(
      "overviewWidgetDataLoaders: readonly OverviewWidgetDataLoader[] = [",
    );
    expect(overviewDataRegistry).not.toContain("overview-widget");
  });

  it("lets GITZMO_FEATURES override the file", () => {
    const root = tempRoot();
    writeFeaturesFile(root, ["analytics", "timeline"]);
    const loaded = loadFeatures({
      rootDir: root,
      env: { GITZMO_FEATURES: "timeline" },
    });
    expect(loaded.source).toBe("env");
    expect(loaded.enabled).toEqual(["timeline"]);
  });
});
