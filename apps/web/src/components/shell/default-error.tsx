import type { ErrorComponentProps } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { EmptyState } from "#/components/illustrations";

export function DefaultErrorComponent({ error, reset }: ErrorComponentProps) {
  const detail = error instanceof Error && error.message ? error.message : null;

  return (
    <div className="route-error" role="alert">
      <div className="route-error-panel">
        <p className="brand-mark">Gitzmo</p>
        <EmptyState
          illustration="error"
          size="lg"
          role="presentation"
          title="Something went wrong"
          description="This page hit an unexpected error. Reload to try again, or go back and open it from the sidebar."
          action={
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
          }
        />
        {detail ? (
          <p className="route-error-detail">
            <code>{detail}</code>
          </p>
        ) : null}
      </div>
    </div>
  );
}
