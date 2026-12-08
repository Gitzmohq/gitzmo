import { Link } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { useId, useState, useTransition } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select";
import { saveRepoReviewSettings } from "#/lib/ai.functions";

const STRICTNESS_OPTIONS = [
  { value: "low", label: "Low — fail only on high severity" },
  { value: "medium", label: "Medium — fail on medium+" },
  { value: "high", label: "High — fail on any finding" },
] as const;

export function RepoReviewSettingsForm(props: {
  orgId: string;
  orgSlug: string;
  repoId: string;
  canConfigure: boolean;
  initial: {
    enabled: boolean;
    ignorePaths: string[];
    strictness: string;
    reviewDrafts: boolean;
    aiKeyVerified: boolean;
  };
}) {
  const [enabled, setEnabled] = useState(props.initial.enabled);
  const [reviewDrafts, setReviewDrafts] = useState(props.initial.reviewDrafts);
  const [strictness, setStrictness] = useState(props.initial.strictness);
  const [ignorePaths, setIgnorePaths] = useState(props.initial.ignorePaths.join("\n"));
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const helpId = useId();
  const reviewsLocked = !props.initial.aiKeyVerified;

  return (
    <form
      className="stack-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (!props.canConfigure) return;
        setMessage(null);
        setError(null);
        startTransition(async () => {
          try {
            await saveRepoReviewSettings({
              data: {
                orgId: props.orgId,
                repoId: props.repoId,
                enabled,
                reviewDrafts,
                strictness,
                ignorePaths: ignorePaths
                  .split("\n")
                  .map((line) => line.trim())
                  .filter(Boolean),
              },
            });
            setMessage("Review settings saved.");
          } catch (err) {
            setError(err instanceof Error ? err.message : "Save failed");
          }
        });
      }}
    >
      <h2>AI review</h2>
      <p className="muted tiny">Per-repository enablement, ignore globs, and strictness.</p>

      <label className="field checkbox-field" htmlFor="review-enabled">
        <input
          id="review-enabled"
          type="checkbox"
          checked={enabled && !reviewsLocked}
          disabled={!props.canConfigure || pending || reviewsLocked}
          aria-describedby={reviewsLocked ? helpId : undefined}
          onChange={(event) => setEnabled(event.currentTarget.checked)}
        />
        <span>Enable AI reviews on this repository</span>
      </label>
      {reviewsLocked ? (
        <p id={helpId} className="muted tiny ai-enable-help">
          Add and test an AI key to enable reviews.{" "}
          <Link to="/$org/settings/ai" params={{ org: props.orgSlug }} className="text-button">
            Open AI settings
          </Link>
        </p>
      ) : null}

      <label className="field checkbox-field" htmlFor="review-drafts">
        <input
          id="review-drafts"
          type="checkbox"
          checked={reviewDrafts}
          disabled={!props.canConfigure || pending}
          onChange={(event) => setReviewDrafts(event.currentTarget.checked)}
        />
        <span>Review draft pull requests</span>
      </label>

      <div className="field">
        <span id="review-strictness-label">Strictness</span>
        <Select
          value={strictness}
          onValueChange={setStrictness}
          disabled={!props.canConfigure || pending}
        >
          <SelectTrigger id="review-strictness" aria-labelledby="review-strictness-label">
            <SelectValue placeholder="Select strictness" />
          </SelectTrigger>
          <SelectContent>
            {STRICTNESS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <label className="field" htmlFor="review-ignore-paths">
        <span>Ignore path globs (one per line)</span>
        <textarea
          id="review-ignore-paths"
          rows={5}
          value={ignorePaths}
          disabled={!props.canConfigure || pending}
          onChange={(event) => setIgnorePaths(event.currentTarget.value)}
        />
      </label>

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

      {props.canConfigure ? (
        <Button className="sdk-button" type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save review settings"}
        </Button>
      ) : (
        <p className="muted tiny">Ask an admin to change review settings.</p>
      )}
    </form>
  );
}
