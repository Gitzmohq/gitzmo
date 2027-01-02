import { Badge, Panel } from "@gitzmo/ui";
import { Link } from "@tanstack/react-router";
import { useState, useTransition } from "react";
import { EmptyState } from "#/components/illustrations";
import { disconnectInstallation, setRepoEnabled, startGithubConnect } from "#/lib/github.functions";

type Installation = {
  id: string;
  installationId: string;
  accountLogin: string;
  accountType: string;
  suspendedAt: Date | string | null;
};

type Repo = {
  id: string;
  fullName: string;
  enabled: boolean;
  private: boolean;
  syncStatus: string;
  installationId: string | null;
  updatedAt: Date | string;
};

export function ConnectionsPanel(props: {
  orgSlug: string;
  orgId: string;
  canConfigure: boolean;
  installations: Installation[];
  repos: Repo[];
  linked?: boolean;
}) {
  const [status, setStatus] = useState<string | null>(
    props.linked ? "GitHub installation linked." : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [repos, setRepos] = useState(props.repos);
  const [installations, setInstallations] = useState(props.installations);

  return (
    <div className="page-stack">
      {status ? (
        <p className="status-ok" role="status">
          {status}
        </p>
      ) : null}
      {error ? (
        <p className="status-warn" role="alert">
          {error}
        </p>
      ) : null}

      <Panel className="settings-panel gitzmo-panel">
        <div className="button-row" style={{ justifyContent: "space-between" }}>
          <div>
            <h2>GitHub App installations</h2>
            <p className="muted tiny">
              Connect the Gitzmo Bot app to one or more GitHub accounts. GitHub authorization is
              used only to confirm you can administer the installation. Multiple installations per
              organization are supported.
            </p>
          </div>
          {props.canConfigure ? (
            <button
              type="button"
              className="sdk-button"
              disabled={pending}
              aria-busy={pending}
              onClick={() => {
                setError(null);
                startTransition(async () => {
                  try {
                    const result = await startGithubConnect({ data: { orgId: props.orgId } });
                    window.location.assign(result.url);
                  } catch (err) {
                    setError(err instanceof Error ? err.message : "Connect failed");
                  }
                });
              }}
            >
              Connect GitHub
            </button>
          ) : (
            <p className="muted tiny">Ask an admin to connect GitHub.</p>
          )}
        </div>

        {installations.length === 0 ? (
          <EmptyState
            illustration="repos"
            title="No installations connected yet"
            description="Connect a GitHub App installation to sync repositories."
            size="md"
          />
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <caption className="sr-only">Connected GitHub installations</caption>
              <thead>
                <tr>
                  <th scope="col">Account</th>
                  <th scope="col">Type</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {installations.map((installation) => (
                  <tr key={installation.id}>
                    <td>
                      <div className="person-cell">
                        <strong>{installation.accountLogin}</strong>
                        <span className="muted tiny">#{installation.installationId}</span>
                      </div>
                    </td>
                    <td>{installation.accountType}</td>
                    <td>
                      {installation.suspendedAt ? <Badge>Suspended</Badge> : <Badge>Active</Badge>}
                    </td>
                    <td>
                      {props.canConfigure ? (
                        <button
                          type="button"
                          className="text-button danger"
                          disabled={pending}
                          onClick={() => {
                            setError(null);
                            startTransition(async () => {
                              try {
                                await disconnectInstallation({
                                  data: {
                                    orgId: props.orgId,
                                    installationRowId: installation.id,
                                  },
                                });
                                setInstallations((prev) =>
                                  prev.filter((item) => item.id !== installation.id),
                                );
                                setRepos((prev) =>
                                  prev.map((item) =>
                                    item.installationId === installation.id
                                      ? { ...item, enabled: false }
                                      : item,
                                  ),
                                );
                                setStatus(`Disconnected ${installation.accountLogin}`);
                              } catch (err) {
                                setError(err instanceof Error ? err.message : "Disconnect failed");
                              }
                            });
                          }}
                        >
                          Disconnect
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Panel className="settings-panel gitzmo-panel">
        <h2>Repositories</h2>
        <p className="muted tiny">Enable repositories you want Gitzmo to sync and review.</p>
        {repos.length === 0 ? (
          <EmptyState
            illustration="repos"
            title="No repositories yet"
            description="Connect GitHub to import and enable repositories."
            size="md"
          />
        ) : (
          <div className="data-table-wrap">
            <table className="data-table">
              <caption className="sr-only">Connected repositories</caption>
              <thead>
                <tr>
                  <th scope="col">Repository</th>
                  <th scope="col">Visibility</th>
                  <th scope="col">Sync</th>
                  <th scope="col">Enabled</th>
                </tr>
              </thead>
              <tbody>
                {repos.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <Link
                        to="/$org/repos/$repoId"
                        params={{ org: props.orgSlug, repoId: item.id }}
                        className="text-button"
                      >
                        {item.fullName}
                      </Link>
                    </td>
                    <td>{item.private ? "Private" : "Public"}</td>
                    <td>
                      <Badge>{item.syncStatus}</Badge>
                    </td>
                    <td>
                      <label className="sr-only" htmlFor={`repo-enabled-${item.id}`}>
                        Enable {item.fullName}
                      </label>
                      <input
                        id={`repo-enabled-${item.id}`}
                        type="checkbox"
                        checked={item.enabled}
                        disabled={!props.canConfigure || pending}
                        onChange={(event) => {
                          const enabled = event.currentTarget.checked;
                          setError(null);
                          startTransition(async () => {
                            try {
                              await setRepoEnabled({
                                data: { orgId: props.orgId, repoId: item.id, enabled },
                              });
                              setRepos((prev) =>
                                prev.map((row) => (row.id === item.id ? { ...row, enabled } : row)),
                              );
                            } catch (err) {
                              setError(err instanceof Error ? err.message : "Update failed");
                            }
                          });
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
