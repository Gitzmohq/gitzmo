import { type ReactNode, useState } from "react";
import {
  moveOverviewWidget,
  type OverviewColSpan,
  type OverviewWidgetPreference,
  reorderOverviewLayout,
  setOverviewWidgetSpan,
} from "./overview-layout";

export function OverviewWidgetChrome(props: {
  widgetId: string;
  label: string;
  colSpan: OverviewColSpan;
  editing: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onSpanChange: (span: OverviewColSpan) => void;
  onMove: (delta: number) => void;
  onDragStart: (id: string) => void;
  onDragOver: (id: string) => void;
  onDrop: (id: string) => void;
  onDragEnd: () => void;
  dragging: boolean;
  children: ReactNode;
}) {
  return (
    <li
      className={`overview-widget-cell${props.dragging ? " is-dragging" : ""}`}
      data-span={props.colSpan}
      data-widget-id={props.widgetId}
      aria-grabbed={props.editing ? props.dragging : undefined}
      onDragOver={(event) => {
        if (!props.editing) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        props.onDragOver(props.widgetId);
      }}
      onDrop={(event) => {
        if (!props.editing) return;
        event.preventDefault();
        props.onDrop(props.widgetId);
      }}
    >
      {props.editing ? (
        <div className="overview-widget-toolbar">
          <button
            type="button"
            className="overview-drag-handle"
            aria-label={`Drag to reorder ${props.label}`}
            draggable
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", props.widgetId);
              props.onDragStart(props.widgetId);
            }}
            onDragEnd={props.onDragEnd}
          >
            ::
          </button>
          <span className="overview-widget-toolbar-label muted tiny">{props.label}</span>
          <fieldset className="overview-span-controls">
            <legend className="sr-only">Column span for {props.label}</legend>
            {([1, 2, 3] as const).map((span) => (
              <button
                key={span}
                type="button"
                className={`overview-span-button${props.colSpan === span ? " is-active" : ""}`}
                aria-pressed={props.colSpan === span}
                aria-label={`${span} column${span === 1 ? "" : "s"}`}
                onClick={() => props.onSpanChange(span)}
              >
                {span}
              </button>
            ))}
          </fieldset>
          <div className="overview-move-controls">
            <button
              type="button"
              className="sdk-button secondary overview-icon-button"
              aria-label={`Move ${props.label} up`}
              disabled={!props.canMoveUp}
              onClick={() => props.onMove(-1)}
            >
              Up
            </button>
            <button
              type="button"
              className="sdk-button secondary overview-icon-button"
              aria-label={`Move ${props.label} down`}
              disabled={!props.canMoveDown}
              onClick={() => props.onMove(1)}
            >
              Down
            </button>
          </div>
        </div>
      ) : null}
      <div className="overview-widget-body" data-col-span={props.colSpan}>
        {/* Remount chart hosts when span changes so canvases pick up the new width. */}
        <div key={`span-${props.colSpan}`} className="overview-widget-span-host">
          {props.children}
        </div>
      </div>
    </li>
  );
}

export function OverviewDashboardGrid(props: {
  layout: OverviewWidgetPreference[];
  editing: boolean;
  labelFor: (id: string) => string;
  onLayoutChange: (layout: OverviewWidgetPreference[]) => void;
  renderWidget: (item: OverviewWidgetPreference) => ReactNode;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const visible = props.layout.filter((item) => item.visible);

  return (
    <ul
      className={`overview-widget-grid${props.editing ? " is-editing" : ""}`}
      aria-label="Overview widgets"
    >
      {visible.map((item, index) => (
        <OverviewWidgetChrome
          key={item.id}
          widgetId={item.id}
          label={props.labelFor(item.id)}
          colSpan={item.colSpan}
          editing={props.editing}
          canMoveUp={index > 0}
          canMoveDown={index < visible.length - 1}
          dragging={dragId === item.id}
          onSpanChange={(span) =>
            props.onLayoutChange(setOverviewWidgetSpan(props.layout, item.id, span))
          }
          onMove={(delta) => {
            const visibleIds = visible.map((entry) => entry.id);
            const from = visibleIds.indexOf(item.id);
            const to = from + delta;
            if (to < 0 || to >= visibleIds.length) return;
            const targetId = visibleIds[to];
            props.onLayoutChange(reorderOverviewLayout(props.layout, item.id, targetId));
          }}
          onDragStart={setDragId}
          onDragOver={() => undefined}
          onDrop={(targetId) => {
            if (!dragId) return;
            props.onLayoutChange(reorderOverviewLayout(props.layout, dragId, targetId));
            setDragId(null);
          }}
          onDragEnd={() => setDragId(null)}
        >
          {props.renderWidget(item)}
        </OverviewWidgetChrome>
      ))}
    </ul>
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
