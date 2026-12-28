import { describe, expect, it } from "vitest";
import { readTools } from "./tools";

describe("mcp read tools", () => {
  it("exposes Phase 3 tools plus bug detection tools in stable order", () => {
    expect(readTools).toEqual([
      "list_repos",
      "get_repo_architecture",
      "get_file_dependencies",
      "get_blast_radius",
      "get_code_hotspots",
      "get_review_analytics",
      "detect_bugs",
      "list_bugs",
      "get_bug",
      "report_bug",
      "update_bug_status",
    ]);
  });
});
