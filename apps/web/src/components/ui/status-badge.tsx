import { Badge } from "#/components/ui/badge";
import { checksStatusLabel, prStateLabel, syncStatusLabel } from "#/lib/format";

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
