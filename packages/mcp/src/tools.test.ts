import { describe, expect, it } from "vitest";
import { readTools } from "./tools";

describe("mcp read tools", () => {
  it("exposes the six Phase 3 tools in stable order", () => {
    expect(readTools).toEqual([
      "list_repos",
      "get_repo_architecture",
      "get_file_dependencies",
      "get_blast_radius",
      "get_code_hotspots",
      "get_review_analytics",
    ]);
  });
});
