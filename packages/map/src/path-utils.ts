/** Sanitize a path segment key for stable Mermaid node ids. */
export function sanitizeMermaidNodeId(path: string): string {
  const cleaned = path.replace(/[^a-zA-Z0-9]/g, "_").replace(/_+/g, "_");
  const trimmed = cleaned.replace(/^_|_$/g, "");
  return trimmed.length > 0 ? trimmed : "root";
}

/** Escape text for Mermaid node labels (double-quoted). */
export function escapeMermaidLabel(label: string): string {
  return label
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, " ")
    .replace(/\[/g, "#91;")
    .replace(/\]/g, "#93;")
    .replace(/\{/g, "#123;")
    .replace(/\}/g, "#125;");
}

export function splitPathSegments(path: string): string[] {
  return path.split("/").filter(Boolean);
}

/** Collapse a file path to a folder key at the given depth (1 = top-level folder). */
export function folderKeyAtDepth(filePath: string, depth: number): string {
  const segments = splitPathSegments(filePath);
  if (segments.length === 0) return "";
  const take = Math.min(depth, segments.length);
  return segments.slice(0, take).join("/");
}
