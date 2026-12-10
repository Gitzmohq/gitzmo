import { FlaskConical } from "lucide-react";
import { Badge } from "#/components/ui/badge";

const NOTICE =
  "Gitzmo is in beta — access is invite-only. Sign-in is limited to allowlisted accounts.";

export function BetaNoticeBanner(props: { className?: string }) {
  return (
    <div
      className={["beta-notice-banner", props.className].filter(Boolean).join(" ")}
      role="status"
      aria-live="polite"
    >
      <FlaskConical size={16} aria-hidden="true" />
      <p>{NOTICE}</p>
    </div>
  );
}

export function BetaNoticeBadge() {
  return (
    <Badge variant="warning" className="beta-notice-badge" title={NOTICE}>
      <FlaskConical size={12} aria-hidden="true" />
      <span>Beta · invite-only</span>
    </Badge>
  );
}
