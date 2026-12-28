import { describe, expect, it } from "vitest";
import { readTools } from "./tools";

describe("bug MCP tools", () => {
  it("registers bug detection tool names", () => {
    for (const name of [
      "detect_bugs",
      "list_bugs",
      "get_bug",
      "report_bug",
      "update_bug_status",
    ] as const) {
      expect(readTools).toContain(name);
    }
  });
});
