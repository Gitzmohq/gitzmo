import type { McpApiKeyRow } from "./mcp-settings-panel";

export const previewMcpUrl = "https://api.gitzmo.dev/mcp";

export const previewMcpKeys: McpApiKeyRow[] = [
  {
    id: "apk_preview_1",
    name: "Cursor agent",
    start: "gz_8f3a",
    prefix: "gz_",
    enabled: true,
    expiresAt: null,
    createdAt: "2026-12-20T10:00:00.000Z",
  },
  {
    id: "apk_preview_2",
    name: "Claude Code CI",
    start: "gz_1c9e",
    prefix: "gz_",
    enabled: true,
    expiresAt: null,
    createdAt: "2026-12-18T15:30:00.000Z",
  },
];

export const previewMcpSnippets = {
  cursor: {
    label: "Cursor",
    filename: "mcp.json",
    content: JSON.stringify(
      {
        mcpServers: {
          gitzmo: {
            url: previewMcpUrl,
            headers: {
              Authorization: "Bearer YOUR_GITZMO_API_KEY",
            },
          },
        },
      },
      null,
      2,
    ),
  },
  claudeCode: {
    label: "Claude Code",
    filename: ".mcp.json",
    content: JSON.stringify(
      {
        mcpServers: {
          gitzmo: {
            type: "http",
            url: previewMcpUrl,
            headers: {
              Authorization: "Bearer YOUR_GITZMO_API_KEY",
            },
          },
        },
      },
      null,
      2,
    ),
  },
  codex: {
    label: "Codex",
    filename: "config.toml",
    content: [
      "[mcp_servers.gitzmo]",
      `url = "${previewMcpUrl}"`,
      'http_headers = { Authorization = "Bearer YOUR_GITZMO_API_KEY" }',
    ].join("\n"),
  },
} as const;
