import type { ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";

export function DefaultErrorComponent({ error, reset }: ErrorComponentProps) {
  const detail = error instanceof Error && error.message ? error.message : null;

  return (
    <div className="route-error" role="alert">
      <div className="route-error-panel">
        <p className="brand-mark">Gitzmo</p>
        <h1 className="route-error-title">Something went wrong</h1>
        <p className="muted route-error-copy">
          This page hit an unexpected error. Reload to try again, or go back and open it from the
          sidebar.
        </p>
        {detail ? (
          <p className="route-error-detail">
            <code>{detail}</code>
          </p>
        ) : null}
        <div className="route-error-actions">
          <Button
            className="sdk-button"
            type="button"
            onClick={() => {
              window.location.reload();
            }}
          >
            Reload
          </Button>
          <Button className="sdk-button secondary" type="button" onClick={reset}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  );
}
