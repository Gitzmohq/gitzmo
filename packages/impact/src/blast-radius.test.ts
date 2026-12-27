import { describe, expect, it } from "vitest";
import { computeBlastRadius } from "./blast-radius";

describe("computeBlastRadius", () => {
  const edges = [
    { sourcePath: "src/util.ts", targetPath: "src/core.ts" },
    { sourcePath: "src/app.ts", targetPath: "src/util.ts" },
    { sourcePath: "src/app.ts", targetPath: "src/core.ts" },
    { sourcePath: "src/app.test.ts", targetPath: "src/app.ts" },
    { sourcePath: "src/util.test.ts", targetPath: "src/util.ts" },
  ];

  it("computes 2-hop reverse dependencies", () => {
    const result = computeBlastRadius({
      changedPaths: ["src/core.ts"],
      edges,
    });
    expect(result.hop1).toEqual(["src/app.ts", "src/util.ts"]);
    expect(result.hop2).toEqual(["src/app.test.ts", "src/util.test.ts"]);
  });

  it("includes second hop dependents", () => {
    const chainEdges = [
      { sourcePath: "a.ts", targetPath: "b.ts" },
      { sourcePath: "b.ts", targetPath: "c.ts" },
      { sourcePath: "d.ts", targetPath: "a.ts" },
    ];
    const result = computeBlastRadius({ changedPaths: ["c.ts"], edges: chainEdges });
    expect(result.hop1).toEqual(["b.ts"]);
    expect(result.hop2).toEqual(["a.ts"]);
  });

  it("flags new cycles in head graph", () => {
    const baseEdges = [
      { sourcePath: "x.ts", targetPath: "y.ts" },
      { sourcePath: "y.ts", targetPath: "z.ts" },
    ];
    const headEdges = [...baseEdges, { sourcePath: "z.ts", targetPath: "x.ts" }];
    const union = [
      ...new Map(headEdges.map((e) => [`${e.sourcePath}->${e.targetPath}`, e])).values(),
    ];
    const result = computeBlastRadius({
      changedPaths: ["x.ts"],
      edges: union,
      baseEdges,
      headEdges,
    });
    expect(result.newCycles.length).toBeGreaterThan(0);
    expect(result.newCycles[0]).toEqual(expect.arrayContaining(["x.ts", "y.ts", "z.ts"]));
  });

  it("finds affected tests via imports and naming", () => {
    const result = computeBlastRadius({
      changedPaths: ["src/app.ts"],
      edges,
    });
    expect(result.affectedTests).toContain("src/app.test.ts");
  });

  it("suggests reviewers from ownership", () => {
    const ownership = new Map([
      ["src/app.ts", [{ login: "alice", commits: 12 }]],
      ["src/core.ts", [{ login: "bob", commits: 4 }]],
    ]);
    const result = computeBlastRadius({
      changedPaths: ["src/core.ts"],
      edges,
      ownership,
    });
    expect(result.suggestedReviewers[0]?.login).toBe("alice");
    expect(result.suggestedReviewers.length).toBeGreaterThan(0);
  });

  it("sets risk level and summary without em dashes", () => {
    const result = computeBlastRadius({
      changedPaths: ["src/core.ts"],
      edges,
    });
    expect(["low", "medium", "high"]).toContain(result.riskLevel);
    expect(result.summary).not.toMatch(/—/);
    expect(result.summary.length).toBeGreaterThan(10);
  });

  it("union graph keeps dependents of renamed paths", () => {
    const result = computeBlastRadius({
      changedPaths: ["src/old-name.ts", "src/new-name.ts"],
      edges: [{ sourcePath: "consumer.ts", targetPath: "src/old-name.ts" }],
    });
    expect(result.hop1).toContain("consumer.ts");
  });
});
