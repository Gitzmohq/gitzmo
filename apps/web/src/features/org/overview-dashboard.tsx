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
  moveOverviewWidget,
  normalizeColSpan,
  type OverviewColSpan,
  type OverviewWidgetPreference,
  setOverviewWidgetSpan,
} from "./overview-layout";
import {
  measureOverviewWidgetCellHeight,
  OVERVIEW_MASONRY_ROW_UNIT_PX,
  overviewMasonryRowSpan,
} from "./overview-masonry";

function useOverviewMasonryLayout(
  enabled: boolean,
  depsKey: string,
  paused = false,
): { gridRef: RefObject<HTMLUListElement | null> } {
  const gridRef = useRef<HTMLUListElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  // depsKey remounts packing when widget order or column spans change.
  // biome-ignore lint/correctness/useExhaustiveDependencies: depsKey is the layout signal
  useLayoutEffect(() => {
    if (!enabled) return;
    const grid = gridRef.current;
    if (!grid) return;

    let frame = 0;
    const pack = () => {
      frame = 0;
      // Keep row spans stable while a tile is dragged so the placeholder does not collapse.
      if (pausedRef.current) return;
      const styles = window.getComputedStyle(grid);
      const rowGap = Number.parseFloat(styles.rowGap || styles.gap || "0") || 0;
      const cells = grid.querySelectorAll<HTMLElement>(".overview-widget-cell");
      for (const cell of cells) {
        if (cell.classList.contains("is-dragging")) continue;
        // Clear the previous span so scrollHeight reflects natural content height.
        const previousSpan = cell.style.gridRowEnd;
        cell.style.gridRowEnd = "span 1";
        const height = measureOverviewWidgetCellHeight(cell);
        const span = overviewMasonryRowSpan(height, rowGap, OVERVIEW_MASONRY_ROW_UNIT_PX);
        const next = `span ${span}`;
        if (previousSpan !== next || cell.dataset.masonrySpan !== String(span)) {
          cell.dataset.masonrySpan = String(span);
          cell.style.gridRowEnd = next;
        } else {
          cell.style.gridRowEnd = previousSpan;
        }
      }
    };

    const schedule = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(pack);
    };

    schedule();
    const observer = new ResizeObserver(schedule);
    observer.observe(grid);
    for (const cell of grid.querySelectorAll(".overview-widget-cell")) {
      observer.observe(cell);
    }
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [enabled, depsKey]);

  return { gridRef };
}

function spanLabel(span: OverviewColSpan): string {
  return span === 1 ? "1 col" : `${span} cols`;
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

function OverviewResizeHandle(props: {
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

  return (
    <button
      ref={handleRef}
      type="button"
      className="overview-resize-handle"
      aria-label={`Resize ${props.label}. Currently ${spanLabel(props.colSpan)}. Drag horizontally to change column span.`}
      title="Drag to resize columns"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const handle = handleRef.current;
        if (!handle) return;
        const grid = handle.closest(".overview-widget-grid");
        if (!grid) return;

        const gridRect = grid.getBoundingClientRect();
        const styles = window.getComputedStyle(grid);
        const gap = Number.parseFloat(styles.columnGap || styles.gap || "0") || 0;
        const template = styles.gridTemplateColumns.split(" ").filter(Boolean);
        const columnCount = Math.max(1, template.length || 3);
        const columnWidth = (gridRect.width - gap * Math.max(0, columnCount - 1)) / columnCount;
        if (columnWidth <= 0) return;

        const startX = event.clientX;
        const startSpan = props.colSpan;
        let latest = startSpan;
        const pointerId = event.pointerId;
        handle.setPointerCapture(pointerId);
        handle.classList.add("is-resizing");
        props.onPreview(startSpan);

        const onMove = (moveEvent: PointerEvent) => {
          const deltaCols = Math.round((moveEvent.clientX - startX) / columnWidth);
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

function OverviewWidgetFrame(props: {
  widgetId: string;
  label: string;
  colSpan: OverviewColSpan;
  editing: boolean;
  previewSpan?: OverviewColSpan | null;
  dragging?: boolean;
  overlay?: boolean;
  style?: CSSProperties;
  dragHandleRef?: (node: HTMLElement | null) => void;
  dragHandleProps?: Record<string, unknown>;
  cellProps?: Record<string, unknown>;
  cellRef?: (node: HTMLElement | null) => void;
  onPreviewSpan?: (span: OverviewColSpan | null) => void;
  onSpanChange?: (span: OverviewColSpan) => void;
  children: ReactNode;
}) {
  const displaySpan = props.previewSpan ?? props.colSpan;

  return (
    <li
      ref={props.cellRef}
      className={`overview-widget-cell${props.dragging ? " is-dragging" : ""}${
        props.overlay ? " is-drag-overlay" : ""
      }${props.previewSpan ? " is-resizing" : ""}`}
      data-span={displaySpan}
      data-widget-id={props.widgetId}
      style={props.style}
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
            className={`overview-span-badge${props.previewSpan ? " is-live" : ""}`}
            aria-live="polite"
          >
            {spanLabel(displaySpan)}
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
        <OverviewResizeHandle
          label={props.label}
          colSpan={props.colSpan}
          onPreview={props.onPreviewSpan}
          onCommit={props.onSpanChange}
        />
      ) : null}
    </li>
  );
}

function SortableOverviewWidget(props: {
  widgetId: string;
  label: string;
  colSpan: OverviewColSpan;
  onSpanChange: (span: OverviewColSpan) => void;
  children: ReactNode;
}) {
  const [previewSpan, setPreviewSpan] = useState<OverviewColSpan | null>(null);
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
      editing
      previewSpan={previewSpan}
      dragging={isDragging}
      style={style}
      cellRef={setNodeRef}
      cellProps={listeners}
      dragHandleRef={setActivatorNodeRef}
      dragHandleProps={{ ...attributes, ...listeners }}
      onPreviewSpan={setPreviewSpan}
      onSpanChange={props.onSpanChange}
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
  const masonryKey = visible.map((item) => `${item.id}:${item.colSpan}`).join("|");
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
              onSpanChange={(span) =>
                props.onLayoutChange(setOverviewWidgetSpan(props.layout, item.id, span))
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
