import { Panel } from "@gitzmo/ui";
import { Check, Copy, KeyRound, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState } from "#/components/illustrations";

export type McpApiKeyRow = {
  id: string;
  name: string | null;
  start: string | null;
  prefix: string | null;
  enabled: boolean;
  expiresAt: string | null;
  createdAt: string;
};

export type McpSnippet = {
  label: string;
  filename: string;
  content: string;
};

export type McpSettingsPanelProps = {
  mcpUrl: string;
  canManage: boolean;
  keys: McpApiKeyRow[];
  snippets: {
    cursor: McpSnippet;
    claudeCode: McpSnippet;
    codex: McpSnippet;
  };
  onCreate?: (name: string) => Promise<{ rawKey: string; key: McpApiKeyRow } | null>;
  onRevoke?: (keyId: string) => Promise<void>;
};

/** Prefer the key start snippet; avoid doubling prefix when start already includes it. */
export function formatApiKeyPreview(key: Pick<McpApiKeyRow, "start" | "prefix">): string {
  const start = (key.start || "").trim();
  if (start) return `${start}…`;
  const prefix = (key.prefix || "gz_").trim();
  return `${prefix}…`;
}

function CopyButton(props: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="sdk-button secondary gz-mcp-copy"
      onClick={async () => {
        await navigator.clipboard.writeText(props.value);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
      {copied ? "Copied" : props.label}
    </button>
  );
}

export function McpSettingsPanel(props: McpSettingsPanelProps) {
  const [name, setName] = useState("Cursor agent");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);
  const [keys, setKeys] = useState(props.keys);
  const [activeSnippet, setActiveSnippet] = useState<"cursor" | "claudeCode" | "codex">("cursor");

  const snippet = props.snippets[activeSnippet];
  const visibleKeys = useMemo(
    () => keys.filter((key) => key.enabled).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [keys],
  );

  return (
    <div className="gz-mcp-settings" data-preview="mcp-settings">
      <Panel title="API Keys & MCP" className="settings-panel">
        <p className="muted">
          Create org-scoped API keys for coding agents. Keys authenticate Streamable HTTP requests
          to <code>{props.mcpUrl}</code>.
        </p>

        {props.canManage ? (
          <form
            className="gz-mcp-create"
            onSubmit={(event) => {
              event.preventDefault();
              if (!props.onCreate) return;
              setPending(true);
              setError(null);
              void props
                .onCreate(name)
                .then((created) => {
                  if (!created) return;
                  setRevealedKey(created.rawKey);
                  setKeys((prev) => [created.key, ...prev]);
                })
                .catch((err: unknown) => {
                  setError(err instanceof Error ? err.message : "Failed to create key");
                })
                .finally(() => setPending(false));
            }}
          >
            <label className="gz-mcp-field">
              <span>Key name</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Cursor agent"
                required
              />
            </label>
            <button type="submit" className="sdk-button" disabled={pending || !name.trim()}>
              <KeyRound size={14} aria-hidden />
              {pending ? "Creating…" : "Create API key"}
            </button>
          </form>
        ) : (
          <p className="muted">Only org admins and owners can create or revoke API keys.</p>
        )}

        {error ? <p className="gz-explain-error">{error}</p> : null}

        {revealedKey ? (
          <div className="gz-mcp-revealed">
            <p>Copy this key now. It is shown only once and cannot be retrieved again.</p>
            <code className="gz-mcp-raw-key">{revealedKey}</code>
            <CopyButton value={revealedKey} label="Copy key" />
          </div>
        ) : null}

        <div className="gz-mcp-key-list">
          <h3>Active keys</h3>
          {visibleKeys.length === 0 ? (
            <EmptyState illustration="generic" size="sm" description="No API keys yet." />
          ) : (
            <ul>
              {visibleKeys.map((key) => (
                <li key={key.id}>
                  <div>
                    <strong>{key.name || "Untitled key"}</strong>
                    <p className="muted">
                      {formatApiKeyPreview(key)} · created{" "}
                      {new Date(key.createdAt).toLocaleString()}
                    </p>
                  </div>
                  {props.canManage && props.onRevoke ? (
                    <button
                      type="button"
                      className="sdk-button secondary"
                      onClick={() => {
                        void props.onRevoke?.(key.id).then(() => {
                          setKeys((prev) =>
                            prev.map((row) =>
                              row.id === key.id ? { ...row, enabled: false } : row,
                            ),
                          );
                        });
                      }}
                    >
                      <Trash2 size={14} aria-hidden />
                      Revoke
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      <Panel title="MCP setup snippets" className="settings-panel">
        <div className="gz-mcp-snippet-tabs" role="tablist" aria-label="MCP clients">
          {(
            [
              ["cursor", "Cursor"],
              ["claudeCode", "Claude Code"],
              ["codex", "Codex"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activeSnippet === id}
              className={activeSnippet === id ? "gz-map-tab is-active" : "gz-map-tab"}
              onClick={() => setActiveSnippet(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="muted">
          Paste into <code>{snippet.filename}</code>. Replace <code>YOUR_GITZMO_API_KEY</code> with
          a key created above.
        </p>
        <pre className="gz-mcp-snippet">{snippet.content}</pre>
        <CopyButton value={snippet.content} label="Copy snippet" />
      </Panel>
    </div>
  );
}
