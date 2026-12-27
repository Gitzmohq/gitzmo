export function mcpSetupSnippets(options: { mcpUrl: string }) {
  const url = options.mcpUrl;
  return {
    cursor: {
      label: "Cursor",
      filename: "mcp.json",
      content: JSON.stringify(
        {
          mcpServers: {
            gitzmo: {
              url,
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
              url,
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
        `url = "${url}"`,
        'http_headers = { Authorization = "Bearer YOUR_GITZMO_API_KEY" }',
      ].join("\n"),
    },
  } as const;
}
