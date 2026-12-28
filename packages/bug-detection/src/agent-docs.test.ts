import { describe, expect, it } from "vitest";
import {
  getAgentDoc,
  getBugsJsonExample,
  getLlmsTxt,
  getSkillMd,
  isAgentDocPath,
  listAgentDocPaths,
} from "./agent-docs";

const LINK_RE = /- \[([^\]]+)\]\(([^)]+)\): (.+)/g;

describe("agent docs / llms.txt v2.1", () => {
  it("emits llms.txt with H1, summary, and skill section", () => {
    const text = getLlmsTxt("https://example.com");
    expect(text.startsWith("# Gitzmo\n")).toBe(true);
    expect(text).toContain("\n> ");
    expect(text).toContain("## Skill");
    expect(text).toContain("npx skills add Gitzmohq/gitzmo --skill gitzmo-bugs -y");
    expect(text).toContain("https://example.com/SKILL.md");
    expect(text.length).toBeLessThan(32_000);
    expect(text.includes("\u2014")).toBe(false);
  });

  it("uses bullet link format without duplicate URLs", () => {
    const text = getLlmsTxt("https://example.com");
    const urls: string[] = [];
    for (const match of text.matchAll(LINK_RE)) {
      const url = match[2];
      if (!url) continue;
      urls.push(url);
      expect(match[3]?.length).toBeGreaterThan(0);
    }
    expect(urls.length).toBeGreaterThan(8);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("resolves every linked local doc path", () => {
    const text = getLlmsTxt("");
    const localDocs = [...text.matchAll(/\]\(\/docs\/([^)]+\.md)\)/g)].flatMap((m) =>
      m[1] ? [m[1]] : [],
    );
    expect(localDocs.length).toBeGreaterThan(0);
    for (const path of localDocs) {
      expect(isAgentDocPath(path)).toBe(true);
      if (!isAgentDocPath(path)) continue;
      const body = getAgentDoc(path);
      expect(body.startsWith("# ")).toBe(true);
      expect(body.includes("\u2014")).toBe(false);
    }
  });

  it("serves SKILL.md and bugs.json example without em dashes", () => {
    expect(getSkillMd().startsWith("# Gitzmo Bugs\n")).toBe(true);
    expect(getSkillMd().includes("\u2014")).toBe(false);
    const json = JSON.parse(getBugsJsonExample());
    expect(json.version).toBe(1);
    expect(Array.isArray(json.bugs)).toBe(true);
  });

  it("lists all agent doc paths", () => {
    expect(listAgentDocPaths()).toContain("languages/typescript.md");
  });
});
