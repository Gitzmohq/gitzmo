import { Button } from "@ui-sdk/react/button";
import { useEffect, useState, useTransition } from "react";
import { RelativeTime } from "#/components/ui/relative-time";
import {
  checkUpdatesNow,
  getUpdaterProgress,
  type getUpdatesSettings,
  triggerInstanceUpdate,
} from "#/lib/updates.functions";

type UpdatesPayload = Awaited<ReturnType<typeof getUpdatesSettings>>;

export function UpdatesPanel(props: { orgId: string; initial: UpdatesPayload }) {
  const [data, setData] = useState(props.initial);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState<"compose" | "git" | null>(null);

  const updating = data.updater.state === "running";

  useEffect(() => {
    if (!updating) return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      void (async () => {
        try {
          const updater = await getUpdaterProgress({ data: { orgId: props.orgId } });
          if (cancelled) return;
          setData((prev) => ({ ...prev, updater }));
          if (updater.state === "succeeded") {
            setMessage(
              "Update finished. The app is restarting. Refresh in a moment if the page goes offline.",
            );
          }
          if (updater.state === "failed") {
            setError(updater.message || "Update failed");
          }
        } catch {
          // During restart the web process may briefly disconnect.
        }
      })();
    }, 2000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [props.orgId, updating]);

  async function copyText(kind: "compose" | "git", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setError("Could not copy to clipboard");
    }
  }

  return (
    <div className="updates-panel stack-form">
      <section className="updates-section" aria-labelledby="updates-current-heading">
        <h2 id="updates-current-heading" className="updates-section-title">
          This instance
        </h2>
        <dl className="updates-meta">
          <div>
            <dt>Version</dt>
            <dd>{data.version.version}</dd>
          </div>
          <div>
            <dt>Commit</dt>
            <dd>
              <code title={data.version.gitSha}>{data.version.gitShaShort}</code>
            </dd>
          </div>
          <div>
            <dt>Built</dt>
            <dd>
              {data.version.buildTime ? (
                <RelativeTime value={data.version.buildTime} />
              ) : (
                <span className="muted">Unknown</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Upstream</dt>
            <dd>
              <a
                href={`https://github.com/${data.version.githubRepo}/tree/${data.version.githubRef}`}
                target="_blank"
                rel="noreferrer"
              >
                {data.version.githubRepo}@{data.version.githubRef}
              </a>
            </dd>
          </div>
        </dl>
      </section>

      <section className="updates-section" aria-labelledby="updates-latest-heading">
        <div className="updates-section-head">
          <h2 id="updates-latest-heading" className="updates-section-title">
            Latest available
          </h2>
          <Button
            className="sdk-button"
            type="button"
            disabled={pending || !data.checksEnabled}
            onClick={() => {
              setError(null);
              setMessage(null);
              startTransition(async () => {
                try {
                  const refreshed = await checkUpdatesNow({ data: { orgId: props.orgId } });
                  setData((prev) => ({
                    ...prev,
                    version: refreshed.version,
                    checksEnabled: refreshed.checksEnabled,
                    checkIntervalMs: refreshed.checkIntervalMs,
                    result: refreshed.result,
                  }));
                  setMessage(
                    refreshed.result.updateAvailable
                      ? `Update available: ${refreshed.result.behindBy} commit${refreshed.result.behindBy === 1 ? "" : "s"} behind`
                      : "You are up to date",
                  );
                } catch (err) {
                  setError(err instanceof Error ? err.message : "Check failed");
                }
              });
            }}
          >
            {pending ? "Checking…" : "Check now"}
          </Button>
        </div>

        {!data.checksEnabled ? (
          <p className="muted">
            Automatic update checks are disabled (<code>GITZMO_UPDATE_CHECK_ENABLED=0</code>).
          </p>
        ) : null}

        <dl className="updates-meta">
          <div>
            <dt>Status</dt>
            <dd>
              {data.result.updateAvailable
                ? `${data.result.behindBy} commit${data.result.behindBy === 1 ? "" : "s"} behind`
                : "Up to date"}
            </dd>
          </div>
          <div>
            <dt>Latest commit</dt>
            <dd>
              {data.result.latestShaShort ? (
                data.result.compareUrl ? (
                  <a href={data.result.compareUrl} target="_blank" rel="noreferrer">
                    <code>{data.result.latestShaShort}</code>
                  </a>
                ) : (
                  <code>{data.result.latestShaShort}</code>
                )
              ) : (
                <span className="muted">Unknown</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Last checked</dt>
            <dd>
              <RelativeTime value={data.result.checkedAt} />
            </dd>
          </div>
          {data.result.latestRelease ? (
            <div>
              <dt>Latest release</dt>
              <dd>
                <a href={data.result.latestRelease.url} target="_blank" rel="noreferrer">
                  {data.result.latestRelease.name}
                </a>
              </dd>
            </div>
          ) : null}
        </dl>

        {data.result.error ? (
          <p role="status" className="muted">
            Note: {data.result.error}
          </p>
        ) : null}

        {data.result.commits.length > 0 ? (
          <div className="updates-commits">
            <h3 className="updates-commits-title">New commits</h3>
            <ul className="updates-commit-list">
              {data.result.commits.map((commit) => (
                <li key={commit.sha}>
                  <a href={commit.url} target="_blank" rel="noreferrer">
                    <code>{commit.shaShort}</code>
                  </a>
                  <span>{commit.title}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section className="updates-section" aria-labelledby="updates-apply-heading">
        <h2 id="updates-apply-heading" className="updates-section-title">
          Apply update
        </h2>

        {data.updaterConfigured ? (
          <>
            <p className="muted">
              One-click update pulls <code>{data.version.githubRef}</code>, rebuilds the Compose
              stack, and restarts services. Only owners can start it. The web container does not
              mount the Docker socket; the optional updater sidecar does.
            </p>
            {data.canApply ? (
              <Button
                className="sdk-button"
                type="button"
                disabled={pending || updating || !data.result.updateAvailable}
                onClick={() => {
                  setError(null);
                  setMessage(null);
                  startTransition(async () => {
                    try {
                      const started = await triggerInstanceUpdate({
                        data: { orgId: props.orgId },
                      });
                      setData((prev) => ({ ...prev, updater: started.updater }));
                      setMessage(started.message);
                    } catch (err) {
                      setError(err instanceof Error ? err.message : "Could not start update");
                    }
                  });
                }}
              >
                {updating ? "Updating…" : "Update now"}
              </Button>
            ) : (
              <p className="muted">Ask an organization owner to apply the update.</p>
            )}

            {(updating || data.updater.log.length > 0) && (
              <div className="updates-progress" aria-live="polite">
                <div className="updates-progress-head">
                  <strong>{data.updater.phase || data.updater.state}</strong>
                  {data.updater.message ? (
                    <span className="muted">{data.updater.message}</span>
                  ) : null}
                </div>
                <pre className="updates-log">{data.updater.log.slice(-40).join("\n")}</pre>
              </div>
            )}
          </>
        ) : (
          <>
            <p className="muted">
              The updater sidecar is not configured on this instance. Use the manual steps below, or
              enable the <code>with-updater</code> Compose profile (see self-hosting docs).
            </p>
            <div className="updates-manual">
              <div className="updates-manual-block">
                <div className="updates-section-head">
                  <h3 className="updates-commits-title">Docker Compose</h3>
                  <Button
                    className="sdk-button"
                    type="button"
                    onClick={() => void copyText("compose", data.manual.compose)}
                  >
                    {copied === "compose" ? "Copied" : "Copy"}
                  </Button>
                </div>
                <pre className="updates-log">{data.manual.compose}</pre>
              </div>
              <div className="updates-manual-block">
                <div className="updates-section-head">
                  <h3 className="updates-commits-title">Git checkout</h3>
                  <Button
                    className="sdk-button"
                    type="button"
                    onClick={() => void copyText("git", data.manual.gitCheckout)}
                  >
                    {copied === "git" ? "Copied" : "Copy"}
                  </Button>
                </div>
                <pre className="updates-log">{data.manual.gitCheckout}</pre>
              </div>
            </div>
          </>
        )}
      </section>

      {message ? (
        <p role="status" className="muted">
          {message}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="status-warn">
          {error}
        </p>
      ) : null}
    </div>
  );
}
