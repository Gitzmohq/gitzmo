import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./empty-state";
import { ILLUSTRATION_NAMES } from "./scenes";

describe("EmptyState", () => {
  it("renders title and description with a decorative svg", () => {
    const html = renderToStaticMarkup(
      <EmptyState
        illustration="repos"
        title="No repositories yet"
        description="Connect GitHub to import repos."
      />,
    );
    expect(html).toContain("No repositories yet");
    expect(html).toContain("Connect GitHub to import repos.");
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('role="status"');
    expect(html).toContain("gz-illust-svg");
  });

  it("exposes every named illustration scene", () => {
    for (const name of ILLUSTRATION_NAMES) {
      const html = renderToStaticMarkup(
        <EmptyState illustration={name} description={`${name} empty`} size="sm" />,
      );
      expect(html).toContain(`${name} empty`);
      expect(html).toContain('viewBox="0 0 160 128"');
    }
  });
});
