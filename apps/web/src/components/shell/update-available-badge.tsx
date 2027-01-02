import { Link } from "@tanstack/react-router";
import { ArrowUpCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "#/components/ui/badge";
import { getUpdateIndicator } from "#/lib/updates.functions";

export function UpdateAvailableBadge(props: { orgId: string; orgSlug: string }) {
  const [state, setState] = useState<{
    visible: boolean;
    updateAvailable: boolean;
    behindBy: number;
  }>({ visible: false, updateAvailable: false, behindBy: 0 });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const indicator = await getUpdateIndicator({ data: { orgId: props.orgId } });
        if (cancelled) return;
        setState({
          visible: indicator.visible,
          updateAvailable: indicator.updateAvailable,
          behindBy: indicator.behindBy,
        });
      } catch {
        // Keep the shell quiet if the check fails.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [props.orgId]);

  if (!state.visible || !state.updateAvailable) return null;

  const label = state.behindBy > 0 ? `Update available · ${state.behindBy}` : "Update available";

  return (
    <Link
      to="/$org/settings/updates"
      params={{ org: props.orgSlug }}
      className="update-available-link"
      title="Open Settings → Updates"
    >
      <Badge variant="info" className="update-available-badge">
        <ArrowUpCircle size={12} aria-hidden="true" />
        <span>{label}</span>
      </Badge>
    </Link>
  );
}
