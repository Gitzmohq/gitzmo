import {
  type ColumnDef,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  type SortingState,
  useReactTable,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { type ReactNode, useState } from "react";
import { EmptyState, type IllustrationName } from "#/components/illustrations";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table";
import { cn } from "#/lib/utils";

export type DataTableProps<TData> = {
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  caption?: string;
  emptyMessage?: string;
  emptyIllustration?: IllustrationName;
  emptyTitle?: string;
  loading?: boolean;
  loadingRows?: number;
  footer?: ReactNode;
  className?: string;
};

function alignClass(align: "left" | "center" | "right" | undefined): string | undefined {
  if (align === "right") return "is-align-right";
  if (align === "center") return "is-align-center";
  return undefined;
}

function columnWidthStyle(width: string | undefined): { width: string } | undefined {
  return width ? { width } : undefined;
}

const LOADING_ROW_KEYS = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;

export function DataTable<TData>({
  columns,
  data,
  caption,
  emptyMessage = "No results.",
  emptyIllustration = "generic",
  emptyTitle = "Nothing here yet",
  loading = false,
  loadingRows = 6,
  footer,
  className,
}: DataTableProps<TData>) {
  const [sorting, setSorting] = useState<SortingState>([]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const colCount = Math.max(columns.length, 1);
  const showEmpty = !loading && table.getRowModel().rows.length === 0;

  return (
    <div className={cn("gz-data-table", className)} aria-busy={loading || undefined}>
      <Table>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const canSort = header.column.getCanSort();
                const sorted = header.column.getIsSorted();
                const align = header.column.columnDef.meta?.align;
                const width = header.column.columnDef.meta?.width;
                return (
                  <TableHead
                    key={header.id}
                    className={alignClass(align)}
                    style={columnWidthStyle(width)}
                  >
                    {header.isPlaceholder ? null : canSort ? (
                      <button
                        type="button"
                        className="gz-table-sort"
                        onClick={header.column.getToggleSortingHandler()}
                        aria-label={`Sort by ${String(header.column.columnDef.header)}`}
                      >
                        <span>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                        </span>
                        <span
                          className={cn("gz-table-sort-icon", sorted && "is-active")}
                          aria-hidden="true"
                        >
                          {sorted === "asc" ? (
                            <ArrowUp size={14} />
                          ) : sorted === "desc" ? (
                            <ArrowDown size={14} />
                          ) : (
                            <ArrowUpDown size={14} />
                          )}
                        </span>
                      </button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {loading
            ? LOADING_ROW_KEYS.slice(
                0,
                Math.max(1, Math.min(loadingRows, LOADING_ROW_KEYS.length)),
              ).map((rowKey, cellRowIndex) => (
                <TableRow key={rowKey} className="is-loading" aria-hidden="true">
                  {columns.map((column, cellIndex) => (
                    <TableCell
                      key={`${rowKey}-${column.id ?? `col-${cellIndex}`}`}
                      className={alignClass(column.meta?.align)}
                      style={columnWidthStyle(column.meta?.width)}
                    >
                      <span
                        className={cn(
                          "gz-skeleton gz-skeleton-line",
                          cellRowIndex === 0 || cellIndex === 0
                            ? "gz-skeleton-line-lg"
                            : "gz-skeleton-line-sm",
                        )}
                      />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            : null}

          {!loading
            ? table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => {
                    const truncate =
                      cell.column.columnDef.meta?.truncate ||
                      cell.column.id === "title" ||
                      cell.column.id === "name";
                    return (
                      <TableCell
                        key={cell.id}
                        className={cn(
                          alignClass(cell.column.columnDef.meta?.align),
                          truncate ? "is-truncate" : undefined,
                        )}
                        style={columnWidthStyle(cell.column.columnDef.meta?.width)}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            : null}

          {showEmpty ? (
            <TableRow className="is-empty">
              <TableCell colSpan={colCount}>
                <div className="gz-table-empty">
                  <EmptyState
                    illustration={emptyIllustration}
                    title={emptyTitle}
                    description={emptyMessage}
                    size="md"
                  />
                </div>
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
      {footer ? <div className="gz-data-table-footer">{footer}</div> : null}
    </div>
  );
}
