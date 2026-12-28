const FEATURES = [
  {
    id: "overview",
    title: "Organization Overview",
    summary:
      "Enter Customize mode to drag widgets on the 3-column grid, pull any right edge to span 1, 2, or 3 columns, manage visibility in the Manage widgets drawer, reset to default, and keep your layout persisted.",
    image: "/screenshots/org-overview.png",
    alt: "Gitzmo organization Overview with a customizable 3-column dashboard of chart widgets and attention queues",
  },
  {
    id: "map",
    title: "Repo Map",
    summary:
      "Interactive dependency maps and architecture views so you can navigate the graph, not only the file tree.",
    image: "/screenshots/repo-map.png",
    alt: "Gitzmo repository dependency map with connected nodes, legend, and inspector drawer",
  },
  {
    id: "impact",
    title: "Impact and blast radius",
    summary:
      "PR blast-radius analysis with hop counts, cycles, affected tests, and risk so reviews know what else a change touches.",
    image: "/screenshots/pr-impact.png",
    alt: "Gitzmo pull request blast-radius panel with high risk summary, cycles, and affected files",
  },
  {
    id: "modularity",
    title: "Modularity (2D)",
    summary:
      "Louvain-clustered dependency graphs that highlight communities, circular dependencies, and refactor hotspots.",
    image: "/screenshots/modularity-2d.png",
    alt: "Gitzmo modularity graph showing clustered communities and circular dependency highlights",
  },
  {
    id: "city",
    title: "Code City (3D)",
    summary:
      "A 3D code city with metric-driven buildings, district pads, and historical scrubbing for growth and shrinkage.",
    image: "/screenshots/code-city-3d.png",
    alt: "Gitzmo Code City 3D visualization of a repository as buildings and districts",
  },
  {
    id: "explain",
    title: "AI Explain",
    summary:
      "BYOK plain-English explanations on Map, Modularity, and Code City, plus blast-radius context in AI PR reviews.",
    image: "/screenshots/ai-explain.png",
    alt: "Gitzmo AI Explain drawer with rendered Mermaid diagram and plain-English architecture summary",
  },
  {
    id: "bugs",
    title: "Bug Detection",
    summary:
      "Evidence-gated Bugs tab and Overview widget with on-demand scans, triage, and coding-agent workflows via /llms.txt and SKILL.md for TypeScript/tla-ts/oxlint, Python/ruff, Go, Rust/Kani, SQL/RLS, and Semgrep.",
    image: "/screenshots/bugs-tab.png",
    alt: "Gitzmo Bugs tab with evidence-gated findings, last bug scan time, and Run bug scan action",
  },
  {
    id: "mcp",
    title: "MCP Server",
    summary:
      "Org-scoped API keys and Streamable HTTP MCP tools so coding agents can read architecture, impact, analytics, and bugs safely.",
    image: "/screenshots/mcp-settings.png",
    alt: "Gitzmo MCP settings page with API keys and client setup snippets for Cursor, Claude Code, and Codex",
  },
] as const;

export function FeatureShowcase() {
  return (
    <section className="landing-features" aria-labelledby="landing-features-heading">
      <div className="landing-section-intro">
        <h2 id="landing-features-heading">See the repo, not just the diff</h2>
        <p className="muted">
          Install only the modules you need. Visualizations, analytics, Bug Detection, AI explain,
          and MCP share the same org RLS and BYOK posture as reviews.
        </p>
      </div>
      <div className="landing-feature-list">
        {FEATURES.map((feature) => (
          <article key={feature.id} className="landing-feature" id={`feature-${feature.id}`}>
            <div className="landing-feature-copy">
              <h3>{feature.title}</h3>
              <p className="muted">{feature.summary}</p>
            </div>
            <figure className="landing-feature-media">
              <img
                src={feature.image}
                alt={feature.alt}
                width={1440}
                height={900}
                loading="lazy"
                decoding="async"
              />
            </figure>
          </article>
        ))}
      </div>
    </section>
  );
}
