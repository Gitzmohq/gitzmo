import { describe, expect, it } from "vitest";
import { checksStatusLabel, formatRelative, prStateLabel } from "./format";

describe("checksStatusLabel", () => {
  it("maps unknown to No checks", () => {
    expect(checksStatusLabel("unknown")).toEqual({
      label: "No checks",
      variant: "secondary",
    });
  });

  it("maps success and failure", () => {
    expect(checksStatusLabel("success").label).toBe("Passing");
    expect(checksStatusLabel("failure").label).toBe("Failing");
  });
});

describe("prStateLabel", () => {
  it("maps common PR states", () => {
    expect(prStateLabel("open").variant).toBe("success");
    expect(prStateLabel("merged").variant).toBe("info");
    expect(prStateLabel("closed").variant).toBe("danger");
  });
});

describe("formatRelative", () => {
  it("formats recent timestamps", () => {
    const now = Date.UTC(2026, 0, 1, 12, 0, 0);
    const value = new Date(now - 60_000).toISOString();
    expect(formatRelative(value, now)).toBe("1 minute ago");
  });
});
