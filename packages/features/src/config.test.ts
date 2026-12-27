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
    expect(parseFeatureList("all")).toEqual(["analytics", "timeline"]);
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
    expect(files).toHaveLength(3);

    const disk = JSON.parse(readFileSync(path.join(root, "gitzmo.features.json"), "utf8"));
    expect(disk.selected).toEqual(["analytics"]);
    expect(disk.enabled).toEqual(["analytics"]);

    const webRegistry = readFileSync(path.join(web, "features.ts"), "utf8");
    expect(webRegistry).toContain("hasAnalytics = true");
    expect(webRegistry).toContain("hasTimeline = false");
    expect(webRegistry).toContain('"pathSuffix": "/analytics"');

    const workerRegistry = readFileSync(path.join(worker, "features.ts"), "utf8");
    expect(workerRegistry).toContain("analytics.backfill");
    expect(workerRegistry).toContain('import("@gitzmo/analytics/jobs")');
  });

  it("generates a null analytics loader when disabled", () => {
    const root = tempRoot();
    const worker = path.join(root, "worker-gen");
    writeFeaturesFile(root, []);
    const resolved = loadFeatures({ rootDir: root, env: {} });
    generateFeatureRegistries(resolved, {
      rootDir: root,
      workerGeneratedDir: worker,
      webGeneratedDir: path.join(root, "web-gen"),
      apiGeneratedDir: path.join(root, "api-gen"),
    });
    const workerRegistry = readFileSync(path.join(worker, "features.ts"), "utf8");
    expect(workerRegistry).toContain("hasAnalytics = false");
    expect(workerRegistry).toContain("return null;");
    expect(workerRegistry).toContain('typeof import("@gitzmo/analytics/jobs") | null');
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
