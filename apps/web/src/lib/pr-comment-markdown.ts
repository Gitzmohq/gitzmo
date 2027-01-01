import hljs from "highlight.js/lib/common";
import { Marked } from "marked";
import sanitizeHtml from "sanitize-html";
import { buildMentionLookup, type MentionableMember, mentionHandleForMember } from "./pr-mentions";

const ALLOWED_TAGS = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "br",
  "hr",
  "strong",
  "em",
  "del",
  "s",
  "code",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "a",
  "img",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
  "input",
  "span",
  "div",
];

const marked = new Marked({
  gfm: true,
  breaks: true,
});

marked.use({
  renderer: {
    code({ text, lang }) {
      const language = lang?.trim().split(/\s+/)[0] ?? "";
      const highlighted =
        language && hljs.getLanguage(language)
          ? hljs.highlight(text, { language, ignoreIllegals: true }).value
          : hljs.highlightAuto(text).value;
      const langClass = language ? ` language-${escapeAttr(language)}` : "";
      return `<pre class="pr-md-pre"><code class="hljs${langClass}">${highlighted}</code></pre>`;
    },
  },
});

function escapeAttr(value: string) {
  return value.replace(/[^a-zA-Z0-9_+-]/g, "");
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function mentionMarkup(handle: string, resolved: boolean) {
  const cls = resolved ? "pr-comment-mention is-resolved" : "pr-comment-mention";
  return `<span class="${cls}">@${escapeHtml(handle)}</span>`;
}

/** Highlight @mentions in already-sanitized HTML, skipping code and preformatted blocks. */
export function highlightMentionsInHtml(html: string, members: MentionableMember[]) {
  const lookup = buildMentionLookup(members);
  const parts = html.split(/(<[^>]+>)/g);
  let skipDepth = 0;
  return parts
    .map((part) => {
      if (part.startsWith("<")) {
        const closing = /^<\//.test(part);
        const tag = part.match(/^<\/?([a-zA-Z0-9]+)/)?.[1]?.toLowerCase();
        if (tag === "code" || tag === "pre") {
          skipDepth += closing ? -1 : 1;
          if (skipDepth < 0) skipDepth = 0;
        }
        return part;
      }
      if (skipDepth > 0 || !part) return part;
      return part.replace(/@([A-Za-z0-9._-]+)/g, (_full, handle: string) => {
        const member = lookup.get(handle.toLowerCase());
        if (!member) return mentionMarkup(handle, false);
        return mentionMarkup(mentionHandleForMember(member), true);
      });
    })
    .join("");
}

function hardenLinksAndMedia(html: string) {
  return html
    .replace(/<a\b([^>]*)>/gi, (_full, attrs: string) => {
      const href = attrs.match(/\bhref\s*=\s*("([^"]*)"|'([^']*)')/i);
      const url = href?.[2] ?? href?.[3] ?? "";
      const external = /^https?:/i.test(url);
      const safeAttrs = attrs
        .replace(/\srel\s*=\s*("[^"]*"|'[^']*')/gi, "")
        .replace(/\starget\s*=\s*("[^"]*"|'[^']*')/gi, "");
      if (external) {
        return `<a${safeAttrs} target="_blank" rel="noopener noreferrer nofollow">`;
      }
      return `<a${safeAttrs} rel="noopener noreferrer nofollow">`;
    })
    .replace(/<img\b([^>]*)>/gi, (_full, attrs: string) => {
      const src = attrs.match(/\bsrc\s*=\s*("([^"]*)"|'([^']*)')/i);
      const url = src?.[2] ?? src?.[3] ?? "";
      if (!/^https?:/i.test(url)) return "";
      const cleaned = attrs.replace(/\s(on\w+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
      return `<img${cleaned} loading="lazy" referrerpolicy="no-referrer">`;
    })
    .replace(/<table\b/gi, '<div class="pr-md-table-wrap"><table')
    .replace(/<\/table>/gi, "</table></div>");
}

export function sanitizeCommentHtml(html: string) {
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "name", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height", "loading", "referrerpolicy"],
      code: ["class"],
      pre: ["class"],
      span: ["class"],
      div: ["class"],
      input: ["type", "checked", "disabled"],
      th: ["align"],
      td: ["align"],
      ol: ["start"],
      li: ["class"],
      ul: ["class"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      img: ["http", "https"],
    },
    allowProtocolRelative: false,
    disallowedTagsMode: "discard",
    transformTags: {
      input: (_tagName, attribs) => ({
        tagName: "input",
        attribs: {
          type: "checkbox",
          disabled: "disabled",
          ...(attribs.checked !== undefined ? { checked: "checked" } : {}),
        },
      }),
    },
  });
}

/** Render GitHub-flavored markdown for a comment body, then sanitize and highlight mentions. */
export function renderCommentMarkdown(body: string, members: MentionableMember[] = []) {
  const raw = marked.parse(body, { async: false }) as string;
  const sanitized = sanitizeCommentHtml(raw);
  const hardened = hardenLinksAndMedia(sanitized);
  return highlightMentionsInHtml(hardened, members);
}
