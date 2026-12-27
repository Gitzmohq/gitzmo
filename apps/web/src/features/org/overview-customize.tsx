import { useEffect, useId, useState } from "react";
import type { OverviewWidgetCatalogItem, OverviewWidgetPreference } from "./overview-layout";
import { defaultOverviewLayout } from "./overview-layout";

export function OverviewCustomizePanel(props: {
  open: boolean;
  catalog: readonly OverviewWidgetCatalogItem[];
  layout: OverviewWidgetPreference[];
  saving?: boolean;
  onClose: () => void;
  onSave: (layout: OverviewWidgetPreference[]) => void;
}) {
  const titleId = useId();
  const [draft, setDraft] = useState(props.layout);

  useEffect(() => {
    if (props.open) setDraft(props.layout);
  }, [props.open, props.layout]);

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

  const move = (index: number, delta: number) => {
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= draft.length) return;
    setDraft((current) => {
      const copy = [...current];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, item);
      return copy;
    });
  };

  const toggle = (id: string) => {
    setDraft((current) =>
      current.map((item) => (item.id === id ? { ...item, visible: !item.visible } : item)),
    );
  };

  const reset = () => {
    const featureWidgets = props.catalog
      .filter((item) => item.source === "feature")
      .map((item) => ({ id: item.id, label: item.label }));
    setDraft(defaultOverviewLayout(featureWidgets));
  };

  return (
    <div className="overview-customize-root" role="presentation">
      <button
        type="button"
        className="overview-customize-backdrop"
        aria-label="Close customize panel"
        onClick={props.onClose}
      />
      <aside
        className="overview-customize-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="panel-heading">
          <div>
            <h2 id={titleId}>Customize Overview</h2>
            <p className="muted tiny">Show, hide, and reorder widgets for this organization.</p>
          </div>
          <button type="button" className="text-button" onClick={props.onClose}>
            Close
          </button>
        </div>

        <ol className="overview-customize-list">
          {draft.map((item, index) => (
            <li key={item.id} className="overview-customize-item">
              <label className="overview-customize-toggle">
                <input type="checkbox" checked={item.visible} onChange={() => toggle(item.id)} />
                <span>{labelFor(item.id)}</span>
              </label>
              <div className="overview-customize-actions">
                <button
                  type="button"
                  className="sdk-button secondary overview-icon-button"
                  aria-label={`Move ${labelFor(item.id)} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  Up
                </button>
                <button
                  type="button"
                  className="sdk-button secondary overview-icon-button"
                  aria-label={`Move ${labelFor(item.id)} down`}
                  disabled={index === draft.length - 1}
                  onClick={() => move(index, 1)}
                >
                  Down
                </button>
              </div>
            </li>
          ))}
        </ol>

        <div className="button-row overview-customize-footer">
          <button type="button" className="sdk-button secondary" onClick={reset}>
            Reset to default
          </button>
          <button
            type="button"
            className="sdk-button"
            disabled={props.saving}
            onClick={() => props.onSave(draft)}
          >
            {props.saving ? "Saving…" : "Save layout"}
          </button>
        </div>
      </aside>
    </div>
  );
}
