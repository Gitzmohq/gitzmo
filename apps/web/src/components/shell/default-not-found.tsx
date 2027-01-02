import { Link } from "@tanstack/react-router";
import { EmptyState } from "#/components/illustrations";

export function DefaultNotFoundComponent() {
  return (
    <div className="route-error" role="status">
      <div className="route-error-panel">
        <p className="brand-mark">Gitzmo</p>
        <EmptyState
          illustration="notFound"
          size="lg"
          title="Page not found"
          description="That route does not exist, or you do not have access to it from this workspace."
          action={
            <div className="route-error-actions">
              <Link to="/" className="sdk-button">
                Go home
              </Link>
            </div>
          }
        />
      </div>
    </div>
  );
}
