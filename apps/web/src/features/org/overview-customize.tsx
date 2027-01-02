import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type CSSProperties, useEffect, useId, useState } from "react";
import type {
  OverviewColSpan,
  OverviewWidgetCatalogItem,
  OverviewWidgetPreference,
} from "./overview-layout";
import { defaultOverviewLayout, normalizeColSpan } from "./overview-layout";

function spanLabel(span: OverviewColSpan): string {
  return span === 1 ? "1 col" : `${span} cols`;
}

function SortableDrawerItem(props: {
  item: OverviewWidgetPreference;
  label: string;
  onToggle: () => void;
  onSpanChange: (span: OverviewColSpan) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: props.item.id });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform ? { ...transform, scaleX: 1, scaleY: 1 } : null),
    transition,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`overview-customize-item${isDragging ? " is-dragging" : ""}`}
    >
      <button
        type="button"
        className="overview-drag-handle"
        ref={setActivatorNodeRef}
        aria-label={`Drag to reorder ${props.label}`}
        {...attributes}
        {...listeners}
      >
        ::
      </button>
      <div className="overview-customize-main">
        <label className="overview-customize-toggle">
          <input type="checkbox" checked={props.item.visible} onChange={props.onToggle} />
          <span>{props.label}</span>
        </label>
        <fieldset className="overview-span-controls">
          <legend className="sr-only">Column span for {props.label}</legend>
          {([1, 2, 3] as const).map((span) => (
            <button
              key={span}
              type="button"
              className={`overview-span-button${
                normalizeColSpan(props.item.colSpan) === span ? " is-active" : ""
              }`}
              aria-pressed={normalizeColSpan(props.item.colSpan) === span}
              aria-label={`${spanLabel(span)} for ${props.label}`}
              onClick={() => props.onSpanChange(span)}
            >
              {span}
            </button>
          ))}
        </fieldset>
      </div>
      <span className="overview-customize-visibility muted tiny">
        {props.item.visible ? "Shown" : "Hidden"}
      </span>
    </li>
  );
}

export function OverviewCustomizeBar(props: {
  drawerOpen: boolean;
  saving?: boolean;
  onDone: () => void;
  onReset: () => void;
  onToggleDrawer: () => void;
}) {
  return (
    <section className="overview-customize-bar" aria-label="Customize overview">
      <div className="overview-customize-bar-copy">
        <p className="overview-customize-bar-title">Customizing overview</p>
        <p className="muted tiny">
          Drag widgets to reorder. Drag the right edge for columns, or the bottom edge for height.
        </p>
      </div>
      <div className="overview-customize-bar-actions">
        <button
          type="button"
          className={`sdk-button secondary${props.drawerOpen ? " is-active" : ""}`}
          aria-pressed={props.drawerOpen}
          onClick={props.onToggleDrawer}
        >
          {props.drawerOpen ? "Close widgets" : "Manage widgets"}
        </button>
        <button type="button" className="sdk-button secondary" onClick={props.onReset}>
          Reset to default
        </button>
        <button type="button" className="sdk-button" disabled={props.saving} onClick={props.onDone}>
          {props.saving ? "Saving..." : "Done"}
        </button>
      </div>
    </section>
  );
}

export function OverviewCustomizeDrawer(props: {
  open: boolean;
  catalog: readonly OverviewWidgetCatalogItem[];
  layout: OverviewWidgetPreference[];
  onClose: () => void;
  onChange: (layout: OverviewWidgetPreference[]) => void;
}) {
  const titleId = useId();
  const dndId = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    if (!props.open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.open, props.onClose]);

  if (!props.open) return null;

  const labelFor = (id: string) => props.catalog.find((item) => item.id === id)?.label ?? id;

  const toggle = (id: string) => {
    props.onChange(
      props.layout.map((item) => (item.id === id ? { ...item, visible: !item.visible } : item)),
    );
  };

  const setSpan = (id: string, colSpan: OverviewColSpan) => {
    props.onChange(props.layout.map((item) => (item.id === id ? { ...item, colSpan } : item)));
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = props.layout.findIndex((item) => item.id === active.id);
    const newIndex = props.layout.findIndex((item) => item.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    props.onChange(arrayMove(props.layout, oldIndex, newIndex));
  };

  return (
    <div className="overview-customize-root" role="presentation">
      <button
        type="button"
        className="overview-customize-backdrop"
        aria-label="Close manage widgets"
        onClick={props.onClose}
      />
      <aside
        className="overview-customize-panel"
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
      >
        <div className="panel-heading">
          <div>
            <h2 id={titleId}>Manage widgets</h2>
            <p className="muted tiny">
              Drag to reorder the full list, and toggle visibility for each widget.
            </p>
          </div>
          <button type="button" className="text-button" onClick={props.onClose}>
            Close
          </button>
        </div>

        <DndContext
          id={dndId}
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={onDragEnd}
        >
          <SortableContext
            items={props.layout.map((item) => item.id)}
            strategy={verticalListSortingStrategy}
          >
            <ol className="overview-customize-list">
              {props.layout.map((item) => (
                <SortableDrawerItem
                  key={item.id}
                  item={item}
                  label={labelFor(item.id)}
                  onToggle={() => toggle(item.id)}
                  onSpanChange={(span) => setSpan(item.id, span)}
                />
              ))}
            </ol>
          </SortableContext>
        </DndContext>
      </aside>
    </div>
  );
}

/** Customize shell: edit bar always while editing, drawer only when managing widgets. */
export function OverviewCustomizePanel(props: {
  open: boolean;
  catalog: readonly OverviewWidgetCatalogItem[];
  layout: OverviewWidgetPreference[];
  saving?: boolean;
  onClose: () => void;
  onChange: (layout: OverviewWidgetPreference[]) => void;
  onSave: (layout: OverviewWidgetPreference[]) => void;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!props.open) setDrawerOpen(false);
  }, [props.open]);

  useEffect(() => {
    if (!props.open || drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") props.onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [props.open, drawerOpen, props.onClose]);

  if (!props.open) return null;

  const reset = () => {
    const featureWidgets = props.catalog
      .filter((item) => item.source === "feature")
      .map((item) => ({ id: item.id, label: item.label }));
    props.onChange(defaultOverviewLayout(featureWidgets));
  };

  return (
    <>
      <OverviewCustomizeBar
        drawerOpen={drawerOpen}
        saving={props.saving}
        onDone={() => props.onSave(props.layout)}
        onReset={reset}
        onToggleDrawer={() => setDrawerOpen((value) => !value)}
      />
      <OverviewCustomizeDrawer
        open={drawerOpen}
        catalog={props.catalog}
        layout={props.layout}
        onClose={() => setDrawerOpen(false)}
        onChange={props.onChange}
      />
    </>
  );
}
