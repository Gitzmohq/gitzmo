import { describe, expect, it } from "vitest";
import { chunkDiffFiles } from "./chunk";

describe("chunkDiffFiles", () => {
  it("keeps small files in one chunk", () => {
    const chunks = chunkDiffFiles(
      [
        { path: "a.ts", patch: "line1" },
        { path: "b.ts", patch: "line2" },
      ],
      { maxChars: 10_000 },
    );
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toHaveLength(2);
  });

  it("splits when cumulative size exceeds maxChars", () => {
    const chunks = chunkDiffFiles(
      [
        { path: "a.ts", patch: "x".repeat(80) },
        { path: "b.ts", patch: "y".repeat(80) },
      ],
      { maxChars: 100 },
    );
    expect(chunks.length).toBeGreaterThan(1);
  });

  it("splits a single oversized patch into parts", () => {
    const chunks = chunkDiffFiles([{ path: "big.ts", patch: "z\n".repeat(50) }], {
      maxChars: 40,
    });
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks[0]?.[0]?.path).toMatch(/^big\.ts/);
  });
});
