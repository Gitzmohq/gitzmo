import { useCallback, useEffect, useState } from "react";
import {
  type ExplanationView,
  getCachedExplanation,
  getExplainTokenUsage,
  requestExplanation,
} from "#/lib/explain.functions";
import { ExplainPanel } from "./explain-panel";

type ExplainScopeType = "repo" | "folder" | "file" | "architecture";

export type ExplainScopeControlsProps = {
  orgId?: string;
  repoId?: string;
  scopeType: ExplainScopeType;
  scopePath?: string;
  scopeLabel: string;
  enabled?: boolean;
  /** Preview/static mode: skip server calls and use seeded data. */
  previewExplanation?: ExplanationView | null;
  previewTokenUsage?: { used: number; limit: number } | null;
  embedded?: boolean;
  hideScopeLabel?: boolean;
};

export function ExplainScopeControls(props: ExplainScopeControlsProps) {
  const enabled = props.enabled !== false;
  const isPreview = props.previewExplanation !== undefined || !props.orgId || !props.repoId;

  const [explanation, setExplanation] = useState<ExplanationView | null>(
    props.previewExplanation ?? null,
  );
  const [tokenUsage, setTokenUsage] = useState<{ used: number; limit: number } | null>(
    props.previewTokenUsage ?? null,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scopePath = props.scopePath ?? "";

  const refresh = useCallback(async () => {
    if (isPreview || !props.orgId || !props.repoId || !enabled) return;
    try {
      const [cached, usage] = await Promise.all([
        getCachedExplanation({
          data: {
            orgId: props.orgId,
            repoId: props.repoId,
            scopeType: props.scopeType,
            scopePath,
          },
        }),
        getExplainTokenUsage({ data: { orgId: props.orgId } }),
      ]);
      setExplanation(cached.explanation);
      setTokenUsage({ used: usage.used, limit: usage.limit });
      setError(null);
      return cached.explanation;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load explanation");
      return null;
    }
  }, [enabled, isPreview, props.orgId, props.repoId, props.scopeType, scopePath]);

  useEffect(() => {
    if (isPreview) {
      setExplanation(props.previewExplanation ?? null);
      setTokenUsage(props.previewTokenUsage ?? null);
      return;
    }
    void refresh();
  }, [isPreview, props.previewExplanation, props.previewTokenUsage, refresh]);

  useEffect(() => {
    if (isPreview || !pending) return;
    const timer = window.setInterval(() => {
      void refresh().then((row) => {
        if (row && row.status !== "pending") {
          setPending(false);
        }
      });
    }, 2500);
    return () => window.clearInterval(timer);
  }, [isPreview, pending, refresh]);

  const onGenerate = async (force = false) => {
    if (isPreview) {
      setPending(true);
      window.setTimeout(() => {
        setPending(false);
        setExplanation(props.previewExplanation ?? explanation);
      }, 600);
      return;
    }
    if (!props.orgId || !props.repoId) return;
    setPending(true);
    setError(null);
    try {
      await requestExplanation({
        data: {
          orgId: props.orgId,
          repoId: props.repoId,
          scopeType: props.scopeType,
          scopePath,
          force,
        },
      });
      await refresh();
    } catch (err) {
      setPending(false);
      setError(err instanceof Error ? err.message : "Failed to request explanation");
    }
  };

  if (!enabled && !isPreview) return null;

  return (
    <ExplainPanel
      embedded={props.embedded}
      hideScopeLabel={props.hideScopeLabel}
      scopeLabel={props.scopeLabel}
      explanation={explanation}
      tokenUsage={tokenUsage}
      pending={pending}
      error={error}
      onGenerate={() => void onGenerate(false)}
      onRegenerate={() => void onGenerate(true)}
    />
  );
}
