import { productName } from "@gitzmo/core";
import { Badge, Panel } from "@gitzmo/ui";
import { createFileRoute } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <main className="spike-shell">
      <Panel className="spike-panel" aria-labelledby="hero-heading">
        <div className="sdk-row" style={{ justifyContent: "space-between" }}>
          <img
            src="/brand/gitzmo-teal.svg"
            alt=""
            width={48}
            height={48}
            style={{ display: "block" }}
          />
          <Badge className="gitzmo-badge">SSR spike</Badge>
        </div>
        <p
          style={{
            margin: "0.85rem 0 0",
            color: "var(--ui-accent-text)",
            fontWeight: 700,
            fontSize: "0.95rem",
            letterSpacing: "0.02em",
          }}
        >
          {productName}
        </p>
        <h1 id="hero-heading" style={{ margin: "0.35rem 0 0.5rem", fontSize: "1.75rem" }}>
          UI SDK SSR hydration check
        </h1>
        <p style={{ margin: 0, color: "var(--ui-text-secondary)", maxWidth: "40rem" }}>
          Server-rendered TanStack Start route using Vercel UI SDK components. Confirm the browser
          console has no hydration mismatches.
        </p>
      </Panel>

      <section className="spike-panel" aria-labelledby="controls-heading">
        <h2 id="controls-heading" style={{ marginTop: 0, fontSize: "1rem" }}>
          Interactive controls
        </h2>
        <div className="sdk-row" style={{ marginBottom: "1rem" }}>
          <Button className="sdk-button">Primary action</Button>
          <div className="sdk-row" style={{ gap: "0.5rem" }}>
            <Switch defaultChecked className="sdk-switch" aria-label="Compact density">
              <SwitchThumb className="sdk-switch-thumb" />
            </Switch>
            <span style={{ fontSize: 13 }} aria-hidden="true">
              Compact density
            </span>
          </div>
        </div>

        <SegmentedControl defaultValue="open" className="sdk-segmented" aria-label="PR status">
          <SegmentedControlItem value="open" className="sdk-segmented-item">
            Open
          </SegmentedControlItem>
          <SegmentedControlItem value="merged" className="sdk-segmented-item">
            Merged
          </SegmentedControlItem>
          <SegmentedControlItem value="closed" className="sdk-segmented-item">
            Closed
          </SegmentedControlItem>
        </SegmentedControl>
      </section>

      <section className="spike-panel" aria-labelledby="tabs-heading">
        <h2 id="tabs-heading" style={{ marginTop: 0, fontSize: "1rem" }}>
          Tabs
        </h2>
        <Tabs defaultValue="overview">
          <TabsList className="sdk-tabs-list">
            <TabsTab value="overview" className="sdk-tab">
              Overview
            </TabsTab>
            <TabsTab value="findings" className="sdk-tab">
              Findings
            </TabsTab>
            <TabsTab value="ci" className="sdk-tab">
              CI
            </TabsTab>
          </TabsList>
          <TabsPanel value="overview">
            Overview panel rendered on the server and hydrated in the browser.
          </TabsPanel>
          <TabsPanel value="findings">Findings panel content for hydration checks.</TabsPanel>
          <TabsPanel value="ci">CI panel content for hydration checks.</TabsPanel>
        </Tabs>
      </section>

      <section className="spike-panel" aria-labelledby="dialog-heading">
        <h2 id="dialog-heading" style={{ marginTop: 0, fontSize: "1rem" }}>
          Dialog
        </h2>
        <Dialog>
          <DialogTrigger className="sdk-button">Open review dialog</DialogTrigger>
          <DialogBackdrop className="sdk-dialog-backdrop" />
          <DialogContent className="sdk-dialog-content">
            <DialogTitle style={{ marginTop: 0 }}>Request review</DialogTitle>
            <DialogDescription>
              Popup content should open without hydration warnings.
            </DialogDescription>
            <div style={{ marginTop: "1rem" }}>
              <DialogClose className="sdk-button">Close</DialogClose>
            </div>
          </DialogContent>
        </Dialog>
      </section>
    </main>
  );
}
