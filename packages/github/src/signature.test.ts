import { describe, expect, it } from "vitest";
import { signGithubWebhookBody, verifyGithubWebhookSignature } from "./signature";

const secret = "webhook-test-secret";

describe("verifyGithubWebhookSignature", () => {
  it("accepts a valid signature", () => {
    const body = '{"action":"created","zen":"design for failure"}';
    const signature = signGithubWebhookBody(body, secret);
    expect(
      verifyGithubWebhookSignature({ rawBody: body, signatureHeader: signature, secret }),
    ).toBe(true);
  });

  it("rejects an invalid signature", () => {
    const body = '{"action":"created"}';
    expect(
      verifyGithubWebhookSignature({
        rawBody: body,
        signatureHeader: "sha256=0000000000000000000000000000000000000000000000000000000000000000",
        secret,
      }),
    ).toBe(false);
  });

  it("rejects missing/malformed headers", () => {
    const body = "{}";
    expect(verifyGithubWebhookSignature({ rawBody: body, signatureHeader: null, secret })).toBe(
      false,
    );
    expect(
      verifyGithubWebhookSignature({ rawBody: body, signatureHeader: "sha1=abc", secret }),
    ).toBe(false);
  });

  it("rejects replay with a different body", () => {
    const signature = signGithubWebhookBody('{"n":1}', secret);
    expect(
      verifyGithubWebhookSignature({
        rawBody: '{"n":2}',
        signatureHeader: signature,
        secret,
      }),
    ).toBe(false);
  });
});
