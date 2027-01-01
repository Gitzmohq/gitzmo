import type { RowData } from "@tanstack/react-table";

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData extends RowData, TValue> {
    align?: "left" | "center" | "right";
    truncate?: boolean;
    /** CSS width for fixed-layout tables, e.g. "28%" or "7rem". */
    width?: string;
  }
}
