import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "#/components/ui/select";

export type WorkspaceFilterOption = {
  value: string;
  label: string;
};

export function WorkspaceFilterSelect(props: {
  id?: string;
  "aria-label": string;
  value: string;
  options: WorkspaceFilterOption[];
  onValueChange: (value: string) => void;
  className?: string;
}) {
  return (
    <Select value={props.value} onValueChange={props.onValueChange}>
      <SelectTrigger
        id={props.id}
        aria-label={props["aria-label"]}
        className={["gz-workspace-filter-select", props.className].filter(Boolean).join(" ")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {props.options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function WorkspacePagination(props: {
  page: number;
  totalPages: number;
  total: number;
  label?: string;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const atStart = props.page <= 1;
  const atEnd = props.page >= props.totalPages;
  return (
    <div className="gz-workspace-pagination">
      <p className="gz-workspace-pagination-meta muted tiny">
        {props.label ? `${props.label} · ` : null}
        {props.total} result{props.total === 1 ? "" : "s"} · page {props.page} of {props.totalPages}
      </p>
      <div className="gz-workspace-pagination-controls">
        <button
          type="button"
          className="gz-icon-button"
          disabled={atStart}
          aria-disabled={atStart}
          aria-label="Previous page"
          title="Previous page"
          onClick={() => {
            if (atStart) return;
            props.onPrevious();
          }}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className="gz-icon-button"
          disabled={atEnd}
          aria-disabled={atEnd}
          aria-label="Next page"
          title="Next page"
          onClick={() => {
            if (atEnd) return;
            props.onNext();
          }}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
