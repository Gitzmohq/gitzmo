import { Button } from "@ui-sdk/react/button";
import { useState, useTransition } from "react";
import { clearOrgAiSettings, saveOrgAiSettings } from "#/lib/ai.functions";

type CatalogProvider = {
  id: string;
  label: string;
  models: string[];
};

type SettingsView = {
  configured: boolean;
  provider: string | null;
  model: string | null;
  baseUrl: string | null;
  hasApiKey: boolean;
  updatedAt: Date | string | null;
};

export function AiSettingsForm(props: {
  orgId: string;
  canManage: boolean;
  catalog: CatalogProvider[];
  initial: SettingsView;
}) {
  const [provider, setProvider] = useState(
    props.initial.provider ?? props.catalog[0]?.id ?? "openai",
  );
  const [model, setModel] = useState(props.initial.model ?? "");
  const [baseUrl, setBaseUrl] = useState(props.initial.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [hasKey, setHasKey] = useState(props.initial.hasApiKey);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const selected = props.catalog.find((item) => item.id === provider);
  const needsBaseUrl = provider === "openai-compatible";

  return (
    <form
      className="stack-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!props.canManage) return;
        setMessage(null);
        setError(null);
        startTransition(async () => {
          try {
            await saveOrgAiSettings({
              data: {
                orgId: props.orgId,
                provider,
                model,
                baseUrl: needsBaseUrl ? baseUrl : null,
                apiKey: apiKey.trim() ? apiKey : null,
              },
            });
            setHasKey(true);
            setApiKey("");
            setMessage(
              "AI settings saved. The API key is encrypted at rest and never shown again.",
            );
          } catch (err) {
            setError(err instanceof Error ? err.message : "Save failed");
          }
        });
      }}
    >
      <label className="field" htmlFor="ai-provider">
        <span>Provider</span>
        <select
          id="ai-provider"
          value={provider}
          disabled={!props.canManage || pending}
          onChange={(event) => {
            const next = event.currentTarget.value;
            setProvider(next);
            const nextModels = props.catalog.find((item) => item.id === next)?.models ?? [];
            if (nextModels[0] && !nextModels.includes(model)) {
              setModel(nextModels[0]);
            }
          }}
        >
          {props.catalog.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>

      <label className="field" htmlFor="ai-model">
        <span>Model</span>
        <input
          id="ai-model"
          list="ai-model-suggestions"
          value={model}
          onChange={(event) => setModel(event.currentTarget.value)}
          disabled={!props.canManage || pending}
          required
          placeholder={selected?.models[0] ?? "model-id"}
        />
        <datalist id="ai-model-suggestions">
          {(selected?.models ?? []).map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>
      </label>

      {needsBaseUrl ? (
        <label className="field" htmlFor="ai-base-url">
          <span>Base URL</span>
          <input
            id="ai-base-url"
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.currentTarget.value)}
            disabled={!props.canManage || pending}
            placeholder="https://api.example.com/v1"
          />
        </label>
      ) : null}

      <label className="field" htmlFor="ai-api-key">
        <span>API key {hasKey ? "(leave blank to keep existing)" : ""}</span>
        <input
          id="ai-api-key"
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(event) => setApiKey(event.currentTarget.value)}
          disabled={!props.canManage || pending}
          placeholder={hasKey ? "••••••••" : "sk-…"}
          required={!hasKey}
        />
      </label>

      <p className="muted tiny">
        Keys are encrypted with <code>GITZMO_KEK</code> and are never returned to the browser or
        written to logs.
      </p>

      {message ? (
        <p role="status" className="status-ok">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="status-warn">
          {error}
        </p>
      ) : null}

      {props.canManage ? (
        <div className="button-row">
          <Button className="sdk-button" type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save AI settings"}
          </Button>
          {hasKey ? (
            <Button
              className="sdk-button secondary"
              type="button"
              disabled={pending}
              onClick={() => {
                setError(null);
                setMessage(null);
                startTransition(async () => {
                  try {
                    await clearOrgAiSettings({ data: { orgId: props.orgId } });
                    setHasKey(false);
                    setApiKey("");
                    setMessage("AI settings cleared.");
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Clear failed");
                  }
                });
              }}
            >
              Remove key
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="muted">You need admin or owner permission to manage AI keys.</p>
      )}
    </form>
  );
}
