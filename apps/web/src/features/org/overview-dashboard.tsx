import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  defaultMinRowSpan,
  moveOverviewWidget,
  normalizeColSpan,
  type OverviewColSpan,
  type OverviewWidgetPreference,
  setOverviewWidgetRowSpan,
  setOverviewWidgetSize,
  setOverviewWidgetSpan,
} from "./overview-layout";
import {
  clampOverviewRowSpan,
  measureOverviewWidgetCellHeight,
  OVERVIEW_ABSOLUTE_MIN_ROW_SPAN,
  OVERVIEW_GRID_GAP_PX,
  OVERVIEW_MASONRY_ROW_UNIT_PX,
  overviewMasonryRowPitch,
  overviewMasonryRowSpan,
  packOverviewMasonry,
  resolveOverviewTileHeightPx,
  resolveOverviewTileRowSpan,
  tightenOverviewMasonryColumnGaps,
} from "./overview-masonry";

type HeightMode = "auto" | "manual";

function readOverviewColumnCount(grid: Element): number {
  const styles = window.getComputedStyle(grid);
  const template = styles.gridTemplateColumns.split(" ").filter(Boolean);
  return Math.max(1, template.length || 3);
}

function readOverviewPackGapPx(grid: Element): number {
  const styles = window.getComputedStyle(grid);
  // Row gap is 0 for pixel packing; the configured visual gap lives on column-gap.
  const columnGap = Number.parseFloat(styles.columnGap || styles.gap || "0") || 0;
  return columnGap > 0 ? columnGap : OVERVIEW_GRID_GAP_PX;
}

function clearOverviewCellPlacement(cell: HTMLElement) {
  cell.style.gridColumn = "";
  cell.style.gridRow = "";
  cell.style.gridRowStart = "";
  cell.style.gridRowEnd = "";
  cell.style.gridColumnStart = "";
  cell.style.gridColumnEnd = "";
}

function useOverviewMasonryLayout(
  enabled: boolean,
  depsKey: string,
  paused = false,
): { gridRef: RefObject<HTMLUListElement | null> } {
  const gridRef = useRef<HTMLUListElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // depsKey remounts packing when widget order, spans, or height prefs change.
  // biome-ignore lint/correctness/useExhaustiveDependencies: depsKey is the layout signal
  useLayoutEffect(() => {
    if (!enabled) return;
    const grid = gridRef.current;
    if (!grid) return;

    let frame = 0;
    const pack = () => {
      frame = 0;
      // Keep placements stable while a tile is dragged so the placeholder does not collapse.
      if (pausedRef.current) return;
      const gapPx = readOverviewPackGapPx(grid);
      const columnCount = readOverviewColumnCount(grid);
      const cells = Array.from(grid.querySelectorAll<HTMLElement>(".overview-widget-cell"));
      const inputs: { id: string; colSpan: number; heightPx: number; cell: HTMLElement }[] = [];

      for (const cell of cells) {
        if (cell.classList.contains("is-dragging")) continue;

        const widgetId = cell.dataset.widgetId || `cell-${inputs.length}`;
        const minSpan = clampOverviewRowSpan(defaultMinRowSpan(widgetId));
        const userRaw = cell.dataset.rowSpan;
        const userRowSpan =
          userRaw && userRaw !== "auto"
            ? clampOverviewRowSpan(Number(userRaw), OVERVIEW_ABSOLUTE_MIN_ROW_SPAN)
            : null;

        // Clear placement and force auto sizing so content reports natural height,
        // not a previously stretched manual card or packed track. Use a tall
        // temporary span so overflow:hidden cannot clip tables during measure.
        clearOverviewCellPlacement(cell);
        cell.dataset.heightMode = "auto";
        cell.dataset.contentOverflow = "false";
        cell.style.overflow = "visible";
        cell.style.gridRow = "span 10000";

        const measuredHeight = measureOverviewWidgetCellHeight(cell);
        cell.style.overflow = "";
        const measuredSpan = overviewMasonryRowSpan(
          measuredHeight,
          gapPx,
          OVERVIEW_MASONRY_ROW_UNIT_PX,
        );
        const heightPx = resolveOverviewTileHeightPx({
          measuredHeightPx: measuredHeight,
          gapPx,
          userRowSpan,
          minSpan,
        });
        const logicalSpan = resolveOverviewTileRowSpan({
          measuredSpan,
          minSpan,
          userRowSpan,
        });
        const mode: HeightMode = userRowSpan == null ? "auto" : "manual";
        const contentOverflows = userRowSpan != null && measuredHeight > heightPx + 0.5;
        const declaredSpan = Number(cell.dataset.span || "1");
        const colSpan = Math.min(
          columnCount,
          Math.max(1, Number.isFinite(declaredSpan) ? declaredSpan : 1),
        );

        cell.dataset.heightMode = mode;
        cell.dataset.contentOverflow = contentOverflows ? "true" : "false";
        cell.dataset.masonrySpan = String(logicalSpan);
        cell.dataset.measuredSpan = String(measuredSpan);
        cell.dataset.packedHeight = String(heightPx);

        inputs.push({ id: widgetId, colSpan, heightPx, cell });
      }

      const packed = packOverviewMasonry(
        inputs.map(({ id, colSpan, heightPx }) => ({ id, colSpan, heightPx })),
        columnCount,
        gapPx,
      );
      // Stretch tiles that sit above a hole created by a wider neighbor so column
      // gaps never exceed the configured grid gap.
      const placements = tightenOverviewMasonryColumnGaps(packed, columnCount, gapPx);
      const byId = new Map(placements.map((item) => [item.id, item]));

      for (const input of inputs) {
        const placement = byId.get(input.id);
        if (!placement) continue;
        const cell = input.cell;
        const packedHeight = Math.max(1, Math.ceil(placement.heightPx));
        // Auto tiles that were stretched to close a hole need the same fill styles
        // as a taller manual resize so the card absorbs the extra height.
        if (cell.dataset.heightMode === "auto" && packedHeight > input.heightPx + 0.5) {
          cell.dataset.heightMode = "manual";
          cell.dataset.contentOverflow = "false";
        }
        cell.dataset.packedHeight = String(packedHeight);
        cell.style.gridColumn = `${placement.columnStart + 1} / span ${placement.colSpan}`;
        cell.style.gridRow = `${Math.floor(placement.topPx) + 1} / span ${packedHeight}`;
      }
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(pack);
    };

    schedule();
    // Observe content hosts (and the grid width), not the cell box: cell size is
    // derived from the placement we set, so watching it can only feedback-grow.
    const observer = new ResizeObserver(schedule);
    observer.observe(grid);
    const mutationObserver = new MutationObserver(schedule);
    for (const cell of grid.querySelectorAll<HTMLElement>(".overview-widget-cell")) {
      const host = cell.querySelector(".overview-widget-span-host");
      if (host) {
        observer.observe(host);
        // Async widget bodies (tables/lists) can arrive after the first pack.
        mutationObserver.observe(host, { childList: true, subtree: true, characterData: true });
      }
      const body = cell.querySelector(".overview-widget-body");
      if (body) observer.observe(body);
      const panel = cell.querySelector(".overview-widget, .gz-overview-panel, .gitzmo-panel");
      if (panel) observer.observe(panel);
      const table = cell.querySelector("table, .data-table-wrap, .overview-list");
      if (table) observer.observe(table);
      // Height/width preview updates data attributes before content resizes.
      mutationObserver.observe(cell, {
        attributes: true,
        attributeFilter: ["data-row-span", "data-span"],
      });
    }
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
      mutationObserver.disconnect();
    };
  }, [enabled, depsKey]);

  return { gridRef };
}

function spanLabel(span: OverviewColSpan): string {
  return span === 1 ? "1 col" : `${span} cols`;
}

function rowSpanLabel(span: number | null): string {
  if (span == null) return "auto height";
  return `${span} rows`;
}

function reorderVisibleLayout(
  layout: OverviewWidgetPreference[],
  activeId: string,
  overId: string,
): OverviewWidgetPreference[] {
  if (activeId === overId) return layout;
  const visibleIds = layout.filter((item) => item.visible).map((item) => item.id);
  const from = visibleIds.indexOf(activeId);
  const to = visibleIds.indexOf(overId);
  if (from < 0 || to < 0) return layout;
  const nextVisible = arrayMove(visibleIds, from, to);
  let visibleCursor = 0;
  return layout.map((item) => {
    if (!item.visible) return item;
    const id = nextVisible[visibleCursor] ?? item.id;
    visibleCursor += 1;
    return layout.find((entry) => entry.id === id) ?? item;
  });
}

function readGridMetrics(grid: Element): {
  columnCount: number;
  columnWidth: number;
  rowPitch: number;
  rowGap: number;
} | null {
  const gridRect = grid.getBoundingClientRect();
  const styles = window.getComputedStyle(grid);
  const gap = Number.parseFloat(styles.columnGap || styles.gap || "0") || 0;
  // Visual gap is the column-gap; row-gap is 0 so packing owns vertical spacing.
  const rowGap = gap > 0 ? gap : OVERVIEW_GRID_GAP_PX;
  const template = styles.gridTemplateColumns.split(" ").filter(Boolean);
  const columnCount = Math.max(1, template.length || 3);
  const columnWidth = (gridRect.width - gap * Math.max(0, columnCount - 1)) / columnCount;
  if (columnWidth <= 0) return null;
  return {
    columnCount,
    columnWidth,
    rowGap,
    rowPitch: overviewMasonryRowPitch(rowGap, OVERVIEW_MASONRY_ROW_UNIT_PX),
  };
}

function OverviewColResizeHandle(props: {
  label: string;
  colSpan: OverviewColSpan;
  onPreview: (span: OverviewColSpan | null) => void;
  onCommit: (span: OverviewColSpan) => void;
}) {
  const handleRef = useRef<HTMLButtonElement>(null);
  const onPreview = props.onPreview;

  useEffect(() => {
    return () => onPreview(null);
  }, [onPreview]);

  const nudge = (delta: number) => {
    const next = normalizeColSpan(Math.min(3, Math.max(1, props.colSpan + delta)));
    props.onCommit(next);
  };

  return (
    <button
      ref={handleRef}
      type="button"
      className="overview-resize-handle"
      aria-label={`Resize columns for ${props.label}. Currently ${spanLabel(props.colSpan)}. Drag horizontally or use arrow keys to change column span.`}
      title="Drag to resize columns"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight" || event.key === "ArrowUp") {
          event.preventDefault();
          event.stopPropagation();
          nudge(1);
        } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
          event.preventDefault();
          event.stopPropagation();
          nudge(-1);
        }
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const handle = handleRef.current;
        if (!handle) return;
        const grid = handle.closest(".overview-widget-grid");
        if (!grid) return;
        const metrics = readGridMetrics(grid);
        if (!metrics) return;

        const startX = event.clientX;
        const startSpan = props.colSpan;
        let latest = startSpan;
        const pointerId = event.pointerId;
        handle.setPointerCapture(pointerId);
        handle.classList.add("is-resizing");
        props.onPreview(startSpan);

        const onMove = (moveEvent: PointerEvent) => {
          const deltaCols = Math.round((moveEvent.clientX - startX) / metrics.columnWidth);
          const next = normalizeColSpan(Math.min(3, Math.max(1, startSpan + deltaCols)));
          latest = next;
          props.onPreview(next);
        };

        const onUp = () => {
          handle.releasePointerCapture(pointerId);
          handle.classList.remove("is-resizing");
          handle.removeEventListener("pointermove", onMove);
          handle.removeEventListener("pointerup", onUp);
          handle.removeEventListener("pointercancel", onUp);
          props.onPreview(null);
          props.onCommit(latest);
        };

        handle.addEventListener("pointermove", onMove);
        handle.addEventListener("pointerup", onUp);
        handle.addEventListener("pointercancel", onUp);
      }}
    >
      <span className="overview-resize-grip" aria-hidden="true" />
    </button>
  );
}

function OverviewRowResizeHandle(props: {
  label: string;
  rowSpan: number | null;
  measuredSpan: number;
  minSpan: number;
  variant: "y" | "corner";
  colSpan: OverviewColSpan;
  onPreviewRow: (span: number | null) => void;
  onCommitRow: (span: number) => void;
  onPreviewCol?: (span: OverviewColSpan | null) => void;
  onCommitCol?: (span: OverviewColSpan) => void;
  onCommitSize?: (colSpan: OverviewColSpan, rowSpan: number) => void;
}) {
  const handleRef = useRef<HTMLButtonElement>(null);
  const onPreviewRow = props.onPreviewRow;
  const onPreviewCol = props.onPreviewCol;

  useEffect(() => {
    return () => {
      onPreviewRow(null);
      onPreviewCol?.(null);
    };
  }, [onPreviewRow, onPreviewCol]);

  const currentRows = props.rowSpan ?? Math.max(props.measuredSpan, props.minSpan);
  const resizeMin = OVERVIEW_ABSOLUTE_MIN_ROW_SPAN;

  const nudgeRow = (delta: number) => {
    props.onCommitRow(clampOverviewRowSpan(currentRows + delta, resizeMin));
  };

  const nudgeCol = (delta: number) => {
    if (!props.onCommitCol) return;
    props.onCommitCol(normalizeColSpan(Math.min(3, Math.max(1, props.colSpan + delta))));
  };

  const className =
    props.variant === "corner" ? "overview-resize-handle-corner" : "overview-resize-handle-y";
  const aria =
    props.variant === "corner"
      ? `Resize width and height for ${props.label}. Currently ${spanLabel(props.colSpan)}, ${rowSpanLabel(props.rowSpan)}. Drag or use arrow keys.`
      : `Resize height for ${props.label}. Currently ${rowSpanLabel(props.rowSpan)}. Drag vertically or use arrow keys to change row span.`;

  return (
    <button
      ref={handleRef}
      type="button"
      className={className}
      aria-label={aria}
      title={
        props.variant === "corner" ? "Drag to resize columns and height" : "Drag to resize height"
      }
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          event.stopPropagation();
          nudgeRow(1);
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          event.stopPropagation();
          nudgeRow(-1);
        } else if (props.variant === "corner" && event.key === "ArrowRight") {
          event.preventDefault();
          event.stopPropagation();
          nudgeCol(1);
        } else if (props.variant === "corner" && event.key === "ArrowLeft") {
          event.preventDefault();
          event.stopPropagation();
          nudgeCol(-1);
        }
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const handle = handleRef.current;
        if (!handle) return;
        const grid = handle.closest(".overview-widget-grid");
        const cell = handle.closest(".overview-widget-cell");
        if (!grid || !cell) return;
        const metrics = readGridMetrics(grid);
        if (!metrics || metrics.rowPitch <= 0) return;

        const startX = event.clientX;
        const startClientY = event.clientY;
        const startSpan = currentRows;
        const startCol = props.colSpan;
        let latestRow = startSpan;
        let latestCol = startCol;
        const pointerId = event.pointerId;
        handle.setPointerCapture(pointerId);
        handle.classList.add("is-resizing");
        cell.classList.add("is-resizing");
        props.onPreviewRow(startSpan);
        if (props.variant === "corner") props.onPreviewCol?.(startCol);

        const onMove = (moveEvent: PointerEvent) => {
          const deltaRows = Math.round((moveEvent.clientY - startClientY) / metrics.rowPitch);
          latestRow = clampOverviewRowSpan(startSpan + deltaRows, resizeMin);
          props.onPreviewRow(latestRow);
          if (props.variant === "corner" && props.onPreviewCol) {
            const deltaCols = Math.round((moveEvent.clientX - startX) / metrics.columnWidth);
            latestCol = normalizeColSpan(Math.min(3, Math.max(1, startCol + deltaCols)));
            props.onPreviewCol(latestCol);
          }
        };

        const onUp = () => {
          handle.releasePointerCapture(pointerId);
          handle.classList.remove("is-resizing");
          cell.classList.remove("is-resizing");
          handle.removeEventListener("pointermove", onMove);
          handle.removeEventListener("pointerup", onUp);
          handle.removeEventListener("pointercancel", onUp);
          props.onPreviewRow(null);
          props.onPreviewCol?.(null);
          if (props.variant === "corner" && props.onCommitSize) {
            props.onCommitSize(latestCol, latestRow);
          } else {
            props.onCommitRow(latestRow);
          }
        };

        handle.addEventListener("pointermove", onMove);
        handle.addEventListener("pointerup", onUp);
        handle.addEventListener("pointercancel", onUp);
      }}
    >
      <span
        className={
          props.variant === "corner" ? "overview-resize-grip-corner" : "overview-resize-grip-y"
        }
        aria-hidden="true"
      />
    </button>
  );
}

function OverviewWidgetFrame(props: {
  widgetId: string;
  label: string;
  colSpan: OverviewColSpan;
  rowSpan: number | null;
  editing: boolean;
  previewSpan?: OverviewColSpan | null;
  previewRowSpan?: number | null;
  dragging?: boolean;
  overlay?: boolean;
  style?: CSSProperties;
  dragHandleRef?: (node: HTMLElement | null) => void;
  dragHandleProps?: Record<string, unknown>;
  cellProps?: Record<string, unknown>;
  cellRef?: (node: HTMLElement | null) => void;
  onPreviewSpan?: (span: OverviewColSpan | null) => void;
  onSpanChange?: (span: OverviewColSpan) => void;
  onPreviewRowSpan?: (span: number | null) => void;
  onRowSpanChange?: (span: number) => void;
  onSizeChange?: (colSpan: OverviewColSpan, rowSpan: number) => void;
  children: ReactNode;
}) {
  const displaySpan = props.previewSpan ?? props.colSpan;
  const displayRowSpan = props.previewRowSpan ?? props.rowSpan;
  const minSpan = defaultMinRowSpan(props.widgetId);
  const [measuredSpan, setMeasuredSpan] = useState(minSpan);
  const frameRef = useRef<HTMLLIElement | null>(null);
  // Packing owns grid-column / grid-row; preview only updates data-row-span / data-span.
  const mergedStyle: CSSProperties = { ...props.style };

  useEffect(() => {
    const node = frameRef.current;
    if (!node) return;
    const sync = () => {
      const raw = Number(node.dataset.measuredSpan || node.dataset.masonrySpan || minSpan);
      if (Number.isFinite(raw) && raw > 0) setMeasuredSpan(raw);
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(node, {
      attributes: true,
      attributeFilter: ["data-measured-span", "data-masonry-span"],
    });
    return () => observer.disconnect();
  }, [minSpan]);

  const setRefs = (node: HTMLElement | null) => {
    frameRef.current = node as HTMLLIElement | null;
    props.cellRef?.(node);
  };

  return (
    <li
      ref={setRefs}
      className={`overview-widget-cell${props.dragging ? " is-dragging" : ""}${
        props.overlay ? " is-drag-overlay" : ""
      }${props.previewSpan || props.previewRowSpan != null ? " is-resizing" : ""}`}
      data-span={displaySpan}
      data-row-span={displayRowSpan == null ? "auto" : String(displayRowSpan)}
      data-widget-id={props.widgetId}
      style={mergedStyle}
      aria-roledescription={props.editing ? "sortable widget" : undefined}
      {...(props.cellProps ?? {})}
    >
      {props.editing ? (
        <div className="overview-widget-toolbar">
          <button
            type="button"
            className="overview-drag-handle"
            ref={props.dragHandleRef}
            aria-label={`Drag to reorder ${props.label}`}
            {...(props.dragHandleProps ?? {})}
          >
            ::
          </button>
          <span className="overview-widget-toolbar-label muted tiny">{props.label}</span>
          <span
            className={`overview-span-badge${props.previewSpan || props.previewRowSpan != null ? " is-live" : ""}`}
            aria-live="polite"
          >
            {spanLabel(displaySpan)}
            {" · "}
            {rowSpanLabel(displayRowSpan)}
          </span>
        </div>
      ) : null}
      <div className="overview-widget-body" data-col-span={displaySpan}>
        {/* Remount chart hosts when span changes so canvases pick up the new width. */}
        <div key={`span-${displaySpan}`} className="overview-widget-span-host">
          {props.children}
        </div>
      </div>
      {props.editing && !props.overlay && props.onSpanChange && props.onPreviewSpan ? (
        <OverviewColResizeHandle
          label={props.label}
          colSpan={props.colSpan}
          onPreview={props.onPreviewSpan}
          onCommit={props.onSpanChange}
        />
      ) : null}
      {props.editing && !props.overlay && props.onRowSpanChange && props.onPreviewRowSpan ? (
        <>
          <OverviewRowResizeHandle
            label={props.label}
            rowSpan={props.rowSpan}
            measuredSpan={measuredSpan}
            minSpan={minSpan}
            variant="y"
            colSpan={props.colSpan}
            onPreviewRow={props.onPreviewRowSpan}
            onCommitRow={props.onRowSpanChange}
          />
          <OverviewRowResizeHandle
            label={props.label}
            rowSpan={props.rowSpan}
            measuredSpan={measuredSpan}
            minSpan={minSpan}
            variant="corner"
            colSpan={props.colSpan}
            onPreviewRow={props.onPreviewRowSpan}
            onCommitRow={props.onRowSpanChange}
            onPreviewCol={props.onPreviewSpan}
            onCommitCol={props.onSpanChange}
            onCommitSize={props.onSizeChange}
          />
        </>
      ) : null}
    </li>
  );
}

function SortableOverviewWidget(props: {
  widgetId: string;
  label: string;
  colSpan: OverviewColSpan;
  rowSpan: number | null;
  onSpanChange: (span: OverviewColSpan) => void;
  onRowSpanChange: (span: number) => void;
  onSizeChange: (colSpan: OverviewColSpan, rowSpan: number) => void;
  children: ReactNode;
}) {
  const [previewSpan, setPreviewSpan] = useState<OverviewColSpan | null>(null);
  const [previewRowSpan, setPreviewRowSpan] = useState<number | null>(null);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.widgetId });

  const style: CSSProperties = {
    // Keep the grid slot stable while DragOverlay shows the lifted card.
    // Drop scale so differently sized grid cells do not stretch neighbors.
    transform: isDragging
      ? undefined
      : CSS.Transform.toString(transform ? { ...transform, scaleX: 1, scaleY: 1 } : null),
    transition: isDragging ? undefined : transition,
  };

  return (
    <OverviewWidgetFrame
      widgetId={props.widgetId}
      label={props.label}
      colSpan={props.colSpan}
      rowSpan={props.rowSpan}
      editing
      previewSpan={previewSpan}
      previewRowSpan={previewRowSpan}
      dragging={isDragging}
      style={style}
      cellRef={setNodeRef}
      cellProps={listeners}
      dragHandleRef={setActivatorNodeRef}
      dragHandleProps={{ ...attributes, ...listeners }}
      onPreviewSpan={setPreviewSpan}
      onSpanChange={props.onSpanChange}
      onPreviewRowSpan={setPreviewRowSpan}
      onRowSpanChange={props.onRowSpanChange}
      onSizeChange={props.onSizeChange}
    >
      {props.children}
    </OverviewWidgetFrame>
  );
}

export function OverviewDashboardGrid(props: {
  layout: OverviewWidgetPreference[];
  editing: boolean;
  labelFor: (id: string) => string;
  onLayoutChange: (layout: OverviewWidgetPreference[]) => void;
  renderWidget: (item: OverviewWidgetPreference) => ReactNode;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [overlaySize, setOverlaySize] = useState<{ width: number; height: number } | null>(null);
  const dndId = useId();
  const visible = props.layout.filter((item) => item.visible);
  const masonryKey = visible
    .map((item) => `${item.id}:${item.colSpan}:${item.rowSpan ?? "auto"}`)
    .join("|");
  const { gridRef } = useOverviewMasonryLayout(
    true,
    `${props.editing ? "edit" : "view"}:${masonryKey}`,
    Boolean(activeId),
  );
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const activeItem = activeId ? (visible.find((item) => item.id === activeId) ?? null) : null;

  const onDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
    const rect = event.active.rect.current.initial;
    if (rect && rect.width > 0 && rect.height > 0) {
      setOverlaySize({ width: rect.width, height: rect.height });
      return;
    }
    const node = event.active.data.current?.node as HTMLElement | undefined;
    const fallback = node?.getBoundingClientRect();
    if (fallback && fallback.width > 0 && fallback.height > 0) {
      setOverlaySize({ width: fallback.width, height: fallback.height });
      return;
    }
    setOverlaySize(null);
  };

  const onDragEnd = (event: DragEndEvent) => {
    const overId = event.over?.id;
    const fromId = event.active.id;
    setActiveId(null);
    setOverlaySize(null);
    if (!overId || fromId === overId) return;
    props.onLayoutChange(reorderVisibleLayout(props.layout, String(fromId), String(overId)));
  };

  const onDragCancel = () => {
    setActiveId(null);
    setOverlaySize(null);
  };

  if (!props.editing) {
    return (
      <ul ref={gridRef} className="overview-widget-grid" aria-label="Overview widgets">
        {visible.map((item) => (
          <OverviewWidgetFrame
            key={item.id}
            widgetId={item.id}
            label={props.labelFor(item.id)}
            colSpan={item.colSpan}
            rowSpan={item.rowSpan}
            editing={false}
          >
            {props.renderWidget(item)}
          </OverviewWidgetFrame>
        ))}
      </ul>
    );
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <SortableContext items={visible.map((item) => item.id)} strategy={rectSortingStrategy}>
        <ul ref={gridRef} className="overview-widget-grid is-editing" aria-label="Overview widgets">
          {visible.map((item) => (
            <SortableOverviewWidget
              key={item.id}
              widgetId={item.id}
              label={props.labelFor(item.id)}
              colSpan={item.colSpan}
              rowSpan={item.rowSpan}
              onSpanChange={(span) =>
                props.onLayoutChange(setOverviewWidgetSpan(props.layout, item.id, span))
              }
              onRowSpanChange={(span) =>
                props.onLayoutChange(setOverviewWidgetRowSpan(props.layout, item.id, span))
              }
              onSizeChange={(colSpan, rowSpan) =>
                props.onLayoutChange(
                  setOverviewWidgetSize(props.layout, item.id, { colSpan, rowSpan }),
                )
              }
            >
              {props.renderWidget(item)}
            </SortableOverviewWidget>
          ))}
        </ul>
      </SortableContext>
      <DragOverlay dropAnimation={null}>
        {activeItem ? (
          <div
            className="overview-drag-overlay"
            style={
              overlaySize
                ? { width: overlaySize.width, height: overlaySize.height }
                : { width: "100%", height: "100%" }
            }
          >
            <OverviewWidgetFrame
              widgetId={activeItem.id}
              label={props.labelFor(activeItem.id)}
              colSpan={activeItem.colSpan}
              rowSpan={activeItem.rowSpan}
              editing
              overlay
            >
              {props.renderWidget(activeItem)}
            </OverviewWidgetFrame>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

/** Visible-only move helper kept for tests and callers that already filter. */
export function moveVisibleOverviewWidget(
  layout: OverviewWidgetPreference[],
  id: string,
  delta: number,
): OverviewWidgetPreference[] {
  return moveOverviewWidget(layout, id, delta);
}
