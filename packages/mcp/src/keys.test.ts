import { describe, expect, it } from "vitest";
import {
  extractBearerOrApiKey,
  generateOrgApiKey,
  hashApiKey,
  parseApiKeyMetadata,
} from "./keys";

describe("api key helpers", () => {
  it("hashes deterministically and generates prefixed keys", () => {
    const generated = generateOrgApiKey();
    expect(generated.rawKey.startsWith("gz_")).toBe(true);
    expect(hashApiKey(generated.rawKey)).toBe(generated.hash);
    expect(hashApiKey("other")).not.toBe(generated.hash);
  });

  it("parses org metadata and rejects non-org keys", () => {
    expect(parseApiKeyMetadata(JSON.stringify({ orgId: "org_1", kind: "org" }))).toEqual({
      orgId: "org_1",
      kind: "org",
    });
    expect(parseApiKeyMetadata(JSON.stringify({ orgId: "org_1", kind: "user" }))).toBeNull();
    expect(parseApiKeyMetadata("not-json")).toBeNull();
  });

  it("extracts bearer and x-api-key headers", () => {
    const bearer = extractBearerOrApiKey(
      new Headers({ authorization: "Bearer secret-key" }),
    );
    expect(bearer).toBe("secret-key");
    const xKey = extractBearerOrApiKey(new Headers({ "x-api-key": "from-header" }));
    expect(xKey).toBe("from-header");
    expect(extractBearerOrApiKey(new Headers())).toBeNull();
  });
});
