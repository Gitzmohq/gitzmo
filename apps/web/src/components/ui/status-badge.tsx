import { Badge } from "#/components/ui/badge";
import {
  checksStatusLabel,
  prStateLabel,
  reviewOutcomeLabel,
  reviewRunStatusLabel,
  syncStatusLabel,
} from "#/lib/format";

export function ChecksBadge({ status }: { status: string }) {
  const { label, variant } = checksStatusLabel(status);
  return <Badge variant={variant}>{label}</Badge>;
}

export function PrStateBadge({ state }: { state: string }) {
  const { label, variant } = prStateLabel(state);
  return <Badge variant={variant}>{label}</Badge>;
}

export function SyncStatusBadge({ status }: { status: string }) {
  const { label, variant } = syncStatusLabel(status);
  return <Badge variant={variant}>{label}</Badge>;
}

export function ReviewStatusBadge({ status }: { status: string }) {
  const { label, variant } = reviewRunStatusLabel(status);
  return <Badge variant={variant}>{label}</Badge>;
}

export function ReviewOutcomeBadge({ outcome }: { outcome: string | null | undefined }) {
  const { label, variant } = reviewOutcomeLabel(outcome);
  return <Badge variant={variant}>{label}</Badge>;
}
