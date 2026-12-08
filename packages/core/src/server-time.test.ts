import { describe, expect, it } from "vitest";
import { formatUtcOffsetLabel, getServerTime } from "./server-time";

describe("server time", () => {
  it("formats UTC offsets", () => {
    expect(formatUtcOffsetLabel(0)).toBe("UTC+00:00");
    expect(formatUtcOffsetLabel(330)).toBe("UTC+05:30");
    expect(formatUtcOffsetLabel(-480)).toBe("UTC-08:00");
  });

  it("returns iso, timezone, and offset fields", () => {
    const fixed = new Date("2026-06-08T12:00:00.000Z");
    const payload = getServerTime(fixed);
    expect(payload.iso).toBe("2026-06-08T12:00:00.000Z");
    expect(payload.timezone.length).toBeGreaterThan(0);
    expect(payload.offsetLabel.startsWith("UTC")).toBe(true);
    expect(typeof payload.offsetMinutes).toBe("number");
  });
});
