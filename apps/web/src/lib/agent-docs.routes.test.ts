import {
  getAgentDoc,
  getBugsJsonExample,
  getLlmsTxt,
  getSkillMd,
  isAgentDocPath,
  listAgentDocPaths,
} from "@gitzmo/bug-detection/agent-docs";
import { describe, expect, it } from "vitest";

/**
 * Validates the content behind public agent routes (/llms.txt, /SKILL.md, /docs/*.md, /bugs.json).
 * Route handlers return this content with HTTP 200 and text/plain or text/markdown.
 */
describe("public agent doc routes content", () => {
  it("llms.txt v2.1 structure and linked docs resolve", () => {
    const text = getLlmsTxt("http://localhost:3000");
    expect(text.startsWith("# Gitzmo\n")).toBe(true);
    expect(text).toMatch(/^> /m);
    expect(text).toContain("## Skill");
    expect(text.includes("\u2014")).toBe(false);

    const docs = [...text.matchAll(/\]\((?:https?:\/\/[^)\s]+)?\/docs\/([^)]+\.md)\)/g)].flatMap(
      (m) => (m[1] ? [m[1]] : []),
    );
    expect(docs.length).toBeGreaterThan(0);
    for (const path of docs) {
      expect(isAgentDocPath(path)).toBe(true);
      if (!isAgentDocPath(path)) continue;
      expect(getAgentDoc(path).startsWith("# ")).toBe(true);
    }
  });

  it("SKILL.md and bugs.json are non-empty", () => {
    expect(getSkillMd().length).toBeGreaterThan(200);
    const json = JSON.parse(getBugsJsonExample());
    expect(json.version).toBe(1);
    expect(listAgentDocPaths().length).toBeGreaterThanOrEqual(9);
  });
});
