import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { Database } from "@gitzmo/db";
import { authenticateApiKey, extractBearerOrApiKey } from "./keys";
import { createGitzmoMcpServer } from "./server";

export type HandleMcpRequestOptions = {
  db: Database;
  request: Request;
};

function jsonError(status: number, message: string): Response {
  return Response.json(
    {
      jsonrpc: "2.0",
      error: { code: status === 401 ? -32001 : -32003, message },
      id: null,
    },
    { status },
  );
}

/**
 * Authenticated Streamable HTTP MCP handler (Web Standard Request/Response).
 * Compatible with Hono via `c.req.raw`.
 */
export async function handleMcpRequest(options: HandleMcpRequestOptions): Promise<Response> {
  const rawKey = extractBearerOrApiKey(options.request.headers);
  if (!rawKey) {
    return jsonError(401, "Missing Authorization Bearer token or x-api-key header");
  }

  const auth = await authenticateApiKey({ db: options.db, rawKey });
  if (!auth.ok) {
    return jsonError(auth.status, auth.error);
  }

  const server = createGitzmoMcpServer({
    db: options.db,
    orgId: auth.auth.orgId,
  });

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  await server.connect(transport);
  try {
    return await transport.handleRequest(options.request);
  } finally {
    await transport.close().catch(() => undefined);
    await server.close().catch(() => undefined);
  }
}
