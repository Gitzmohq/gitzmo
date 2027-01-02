import { describe, expect, it } from "vitest";
import { assertSafeEnvValue, envValueHasControlCharacters, formatEnvFileValue } from "./env-value";

describe("env value safety", () => {
  it("detects newline and other control characters", () => {
    expect(envValueHasControlCharacters("safe")).toBe(false);
    expect(envValueHasControlCharacters("bad\nGITZMO=1")).toBe(true);
    expect(envValueHasControlCharacters("bad\r")).toBe(true);
    expect(envValueHasControlCharacters("bad\0")).toBe(true);
  });

  it("refuses control characters when asserting", () => {
    expect(() => assertSafeEnvValue("ok")).not.toThrow();
    expect(() => assertSafeEnvValue("x\ny", "DATABASE_URL")).toThrow(/DATABASE_URL/);
  });

  it("quotes values and escapes dollars for Compose", () => {
    expect(formatEnvFileValue("plain")).toBe('"plain"');
    expect(formatEnvFileValue('say "hi"')).toBe('"say \\"hi\\""');
    expect(formatEnvFileValue("pass$word")).toBe('"pass\\$word"');
    expect(() => formatEnvFileValue("a\nb")).toThrow(/control characters/);
  });
});
