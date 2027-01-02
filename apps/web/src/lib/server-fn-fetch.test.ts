import { describe, expect, it } from "vitest";
import {
  fetchServerFnStrict,
  isTanStackServerFnErrorBody,
  serverFnFailureMessage,
} from "./server-fn-fetch";

describe("isTanStackServerFnErrorBody", () => {
  it("recognizes redirect and not-found payloads", () => {
    expect(isTanStackServerFnErrorBody({ isSerializedRedirect: true })).toBe(true);
    expect(isTanStackServerFnErrorBody({ isNotFound: true })).toBe(true);
  });

  it("rejects Cloudflare-style JSON errors", () => {
    expect(
      isTanStackServerFnErrorBody({
        success: false,
        errors: [{ code: 502, message: "Bad gateway" }],
      }),
    ).toBe(false);
    expect(isTanStackServerFnErrorBody(undefined)).toBe(false);
  });
});

describe("fetchServerFnStrict", () => {
  it("throws on Cloudflare-style JSON 502 instead of returning the body", async () => {
    const cloudflare502 = new Response(
      JSON.stringify({
        success: false,
        errors: [{ code: 502, message: "Bad gateway" }],
      }),
      {
        status: 502,
        headers: { "content-type": "application/json" },
      },
    );

    await expect(
      fetchServerFnStrict("/_serverFn/getUpdaterProgress", undefined, async () => cloudflare502),
    ).rejects.toThrow(/Bad gateway|Server function failed \(502\)/);
  });

  it("passes through TSS-serialized error responses for Start to decode", async () => {
    const serialized = new Response(JSON.stringify({ error: "boom" }), {
      status: 500,
      headers: {
        "content-type": "application/json",
        "x-tss-serialized": "true",
      },
    });

    const response = await fetchServerFnStrict("/_serverFn/x", undefined, async () => serialized);
    expect(response.status).toBe(500);
    expect(response.headers.get("x-tss-serialized")).toBe("true");
  });

  it("passes through TanStack not-found JSON bodies", async () => {
    const notFound = new Response(JSON.stringify({ isNotFound: true }), {
      status: 404,
      headers: { "content-type": "application/json" },
    });

    const response = await fetchServerFnStrict("/_serverFn/x", undefined, async () => notFound);
    expect(response.status).toBe(404);
  });

  it("returns OK responses unchanged", async () => {
    const ok = new Response(JSON.stringify({ state: "running", log: [] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
    const response = await fetchServerFnStrict("/_serverFn/x", undefined, async () => ok);
    expect(response.status).toBe(200);
  });
});

describe("serverFnFailureMessage", () => {
  it("prefers message or error fields when present", () => {
    expect(serverFnFailureMessage(502, { message: "Bad gateway" })).toBe("Bad gateway");
    expect(serverFnFailureMessage(503, { error: "Unavailable" })).toBe("Unavailable");
    expect(serverFnFailureMessage(500, null)).toBe("Server function failed (500)");
  });
});
