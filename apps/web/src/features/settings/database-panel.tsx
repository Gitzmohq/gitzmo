import { Button } from "@ui-sdk/react/button";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  applyDatabaseSettingsUrl,
  type getDatabaseSettings,
  getDatabaseUpdaterProgress,
  testDatabaseSettingsUrl,
} from "#/lib/database-settings.functions";
import {
  applyUpdaterPoll,
  createUpdatePollSession,
  delay,
  nextPollDelayMs,
  RECONNECTING_MESSAGE,
  readUpdaterPollResult,
  UPDATER_POLL_TIMEOUT_MS,
} from "#/lib/updater-progress";

type DatabasePayload = Awaited<ReturnType<typeof getDatabaseSettings>>;

export function DatabasePanel(props: { orgId: string; initial: DatabasePayload }) {
  const [data, setData] = useState(props.initial);
  const [databaseUrl, setDatabaseUrl] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [pending, startTransition] = useTransition();
  const [copied, setCopied] = useState(false);
  const [pollEpoch, setPollEpoch] = useState(0);
  const sessionRef = useRef(createUpdatePollSession(props.initial.updater));

  const updating = data.updater.state === "running";
  const showProgress = updating || data.updater.log.length > 0 || reconnecting;

  useEffect(() => {
    if (!pollEpoch) return;
    let cancelled = false;

    const loop = async () => {
      while (!cancelled) {
        const result = await readUpdaterPollResult(
          () => getDatabaseUpdaterProgress({ data: { orgId: props.orgId } }),
          UPDATER_POLL_TIMEOUT_MS,
        );
        if (cancelled) return;

        const next = applyUpdaterPoll(sessionRef.current, result);
        sessionRef.current = next;
        setReconnecting(next.reconnecting);
        setData((prev) => ({ ...prev, updater: next.lastGood }));

        if (next.failedMessage) {
          setError(next.failedMessage);
          setReconnecting(false);
          return;
        }
        if (next.statusMessage) setMessage(next.statusMessage);
        if (next.stopped) {
          if (next.lastGood.state === "succeeded") {
            setMessage("Database URL applied. Reloading...");
            window.setTimeout(() => window.location.reload(), 1200);
          }
          return;
        }
        await delay(nextPollDelayMs(next));
      }
    };

    void loop();
    return () => {
      cancelled = true;
    };
  }, [pollEpoch, props.orgId]);

  const onTest = () => {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await testDatabaseSettingsUrl({
          data: { orgId: props.orgId, databaseUrl },
        });
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setMessage(`Connection ok: ${result.masked}`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Connection test failed");
      }
    });
  };

  const onApply = () => {
    setError(null);
    setMessage(null);
    startTransition(async () => {
      try {
        const result = await applyDatabaseSettingsUrl({
          data: { orgId: props.orgId, databaseUrl },
        });
        if (!result.ok && result.updaterRequired) {
          setData((prev) => ({ ...prev, manualCommand: result.manualCommand }));
          setError(result.message);
          return;
        }
        if (result.ok) {
          setMessage(result.message);
          const updaterStatus = result.updater;
          if (updaterStatus) {
            setData((prev) => ({
              ...prev,
              updater: updaterStatus,
              current: {
                masked: result.masked,
                host: prev.current?.host ?? null,
                database: prev.current?.database ?? null,
                port: prev.current?.port ?? null,
              },
            }));
            sessionRef.current = createUpdatePollSession(updaterStatus, Date.now(), {
              forceActivity: true,
            });
            setPollEpoch((value) => value + 1);
            setReconnecting(true);
            setMessage(RECONNECTING_MESSAGE);
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not update database URL");
      }
    });
  };

  return (
    <div className="updates-panel stack-form">
      <section className="updates-section" aria-labelledby="database-current-heading">
        <h2 id="database-current-heading" className="updates-section-title">
          Current connection
        </h2>
        <p className="muted tiny">
          Host and database only. The password is never shown in the UI or audit log.
        </p>
        <dl className="database-meta">
          <div>
            <dt>URL</dt>
            <dd>
              <code className="database-masked-url">
                {data.current?.masked ?? "Not configured"}
              </code>
            </dd>
          </div>
          {data.current?.host ? (
            <div>
              <dt>Host</dt>
              <dd>{data.current.host}</dd>
            </div>
          ) : null}
          {data.current?.database ? (
            <div>
              <dt>Database</dt>
              <dd>{data.current.database}</dd>
            </div>
          ) : null}
        </dl>
      </section>

      <section className="updates-section" aria-labelledby="database-update-heading">
        <h2 id="database-update-heading" className="updates-section-title">
          Update connection URI
        </h2>
        <p className="muted tiny">
          Changing the URL does not move data between databases. Migrate the new database separately
          if needed. Existing sessions may drop while services reconnect.
        </p>
        <label className="field" htmlFor="database-url-input">
          <span>New DATABASE_URL</span>
          <input
            id="database-url-input"
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="postgres://user:password@host:5432/dbname"
            value={databaseUrl}
            disabled={pending || updating}
            onChange={(event) => setDatabaseUrl(event.currentTarget.value)}
          />
        </label>
        <div className="updates-section-head">
          <Button
            className="sdk-button secondary"
            type="button"
            disabled={pending || !databaseUrl.trim()}
            onClick={onTest}
          >
            Test connection
          </Button>
          <Button
            className="sdk-button"
            type="button"
            disabled={pending || updating || !databaseUrl.trim()}
            onClick={onApply}
          >
            Save and reconnect
          </Button>
        </div>
        {message ? (
          <p className="muted" role="status">
            {message}
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="status-warn">
            {error}
          </p>
        ) : null}
      </section>

      {showProgress ? (
        <section className="updates-section" aria-labelledby="database-progress-heading">
          <h2 id="database-progress-heading" className="updates-section-title">
            Reconnecting
          </h2>
          <div className="updates-progress" aria-live="polite">
            <div className="updates-progress-head">
              <span>{data.updater.phase || "working"}</span>
              {reconnecting ? (
                <span className="updates-reconnecting">{RECONNECTING_MESSAGE}</span>
              ) : null}
            </div>
            {data.updater.message ? <p className="muted tiny">{data.updater.message}</p> : null}
            {data.updater.log.length > 0 ? (
              <pre className="updates-log">{data.updater.log.slice(-40).join("\n")}</pre>
            ) : null}
          </div>
        </section>
      ) : null}

      {!data.updaterConfigured ? (
        <section className="updates-section" aria-labelledby="database-manual-heading">
          <h2 id="database-manual-heading" className="updates-section-title">
            CLI fallback
          </h2>
          <p className="muted tiny">
            The updater sidecar is not enabled. Apply the URL on the host with this command, then
            recreate services.
          </p>
          <div className="updates-manual-block">
            <div className="updates-section-head">
              <h3 className="updates-commits-title">Host command</h3>
              <Button
                className="sdk-button secondary"
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(data.manualCommand);
                  setCopied(true);
                  window.setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <pre className="updates-log">{data.manualCommand}</pre>
          </div>
        </section>
      ) : null}
    </div>
  );
}
