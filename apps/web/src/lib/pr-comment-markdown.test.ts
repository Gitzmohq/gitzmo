import { describe, expect, it } from "vitest";
import { renderCommentMarkdown, sanitizeCommentHtml } from "./pr-comment-markdown";
import { parseMemberMentions } from "./pr-mentions";

const members = [
  { userId: "u1", name: "Ada Lovelace", email: "ada@example.com" },
  { userId: "u2", name: "Grace Hopper", email: "grace@example.com" },
];

describe("pr comment markdown", () => {
  it("renders headings, emphasis, lists, tables, and task items", () => {
    const html = renderCommentMarkdown(
      [
        "# Title",
        "",
        "Hello **bold** and *italic* and ~~gone~~.",
        "",
        "- item",
        "- [ ] todo",
        "",
        "| A | B |",
        "| --- | --- |",
        "| 1 | 2 |",
      ].join("\n"),
    );
    expect(html).toContain("<h1>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain("<del>gone</del>");
    expect(html).toContain("<ul");
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("pr-md-table-wrap");
    expect(html).toContain("<table>");
  });

  it("highlights fenced code and keeps autolinks safe", () => {
    const html = renderCommentMarkdown(
      "See https://example.com/gitzmo for the design notes.\n\n```ts\nconst n = 1;\n```\n\n![shot](https://cdn.example.com/a.png)",
    );
    expect(html).toContain("hljs");
    expect(html).toContain('href="https://example.com/gitzmo"');
    expect(html).toContain(">https://example.com/gitzmo</a>");
    expect(html).toContain('rel="noopener noreferrer nofollow"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('src="https://cdn.example.com/a.png"');
  });

  it("strips script tags and javascript urls", () => {
    const html = renderCommentMarkdown(
      'Hello <script>alert(1)</script> <img src="javascript:alert(1)"> [x](javascript:alert(1))',
    );
    expect(html.toLowerCase()).not.toContain("<script");
    expect(html.toLowerCase()).not.toContain("javascript:");
    expect(sanitizeCommentHtml('<a href="javascript:alert(1)">x</a>')).not.toContain("javascript:");
  });

  it("highlights mentions outside code and ignores mentions inside code", () => {
    const body = "Ping @AdaLovelace and `@GraceHopper` plus\n```\n@AdaLovelace\n```";
    const html = renderCommentMarkdown(body, members);
    expect(html).toContain('class="pr-comment-mention is-resolved">@AdaLovelace</span>');
    expect(html).toContain("@GraceHopper");
    expect(html).not.toMatch(/<code[^>]*>[\s\S]*pr-comment-mention/);
    const mentions = parseMemberMentions(body, members);
    expect(mentions.map((item) => item.userId)).toEqual(["u1"]);
  });
});
