import { describe, expect, it } from "vitest";
import { outcomeFromFindings } from "./outcome";

describe("outcomeFromFindings", () => {
  it("returns success with no findings", () => {
    expect(outcomeFromFindings([], "medium")).toBe("success");
  });

  it("respects strictness thresholds", () => {
    const low = [{ path: "a.ts", line: 1, severity: "low" as const, message: "nit" }];
    const medium = [{ path: "a.ts", line: 1, severity: "medium" as const, message: "issue" }];
    expect(outcomeFromFindings(low, "high")).toBe("failure");
    expect(outcomeFromFindings(low, "medium")).toBe("success");
    expect(outcomeFromFindings(medium, "medium")).toBe("failure");
    expect(outcomeFromFindings(medium, "low")).toBe("success");
  });
});
