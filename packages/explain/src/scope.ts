import { DEFAULT_IGNORE_PATHS, pathMatchesAnyGlob } from "@gitzmo/ai";
import {
  MAX_FILE_SNIPPET_CHARS,
  MAX_FILES_IN_PROMPT,
  type ExplainScopeType,
} from "./constants";
import { redactSecrets } from "./redact";
import type { ExplainContentEdge, ExplainContentFile } from "./hash";

export type IndexedFile = {
  path: string;
  directory: string;
  language: string | null;
  loc: number | null;
  fanIn: number | null;
  fanOut: number | null;
};

export function normalizeScopePath(scopePath: string | null | undefined): string {
  return (scopePath ?? "").replace(/^\.\//, "").replace(/\/+$/, "");
}

export function selectFilesForScope(
  files: IndexedFile[],
  scopeType: ExplainScopeType,
  scopePath: string,
  ignorePaths: string[] = DEFAULT_IGNORE_PATHS,
): IndexedFile[] {
  const path = normalizeScopePath(scopePath);
  const filtered = files.filter((file) => !pathMatchesAnyGlob(file.path, ignorePaths));

  if (scopeType === "file") {
    return filtered.filter((file) => file.path === path).slice(0, 1);
  }
  if (scopeType === "folder") {
    const prefix = path ? `${path}/` : "";
    return filtered
      .filter((file) => (path ? file.path.startsWith(prefix) || file.directory === path : true))
      .sort((a, b) => (b.fanIn ?? 0) + (b.fanOut ?? 0) - ((a.fanIn ?? 0) + (a.fanOut ?? 0)))
      .slice(0, MAX_FILES_IN_PROMPT);
  }
  // repo + architecture: prefer high connectivity hubs
  return filtered
    .sort((a, b) => (b.fanIn ?? 0) + (b.fanOut ?? 0) - ((a.fanIn ?? 0) + (a.fanOut ?? 0)))
    .slice(0, MAX_FILES_IN_PROMPT);
}

export function selectEdgesForScope(
  edges: ExplainContentEdge[],
  filePaths: Set<string>,
): ExplainContentEdge[] {
  return edges.filter(
    (edge) => filePaths.has(edge.sourcePath) || filePaths.has(edge.targetPath),
  );
}

export function attachRedactedSnippets(
  files: IndexedFile[],
  contentsByPath: Map<string, string>,
): ExplainContentFile[] {
  return files.map((file) => {
    const raw = contentsByPath.get(file.path) ?? "";
    const { text } = redactSecrets(raw.slice(0, MAX_FILE_SNIPPET_CHARS * 2));
    return {
      path: file.path,
      language: file.language,
      loc: file.loc,
      fanIn: file.fanIn,
      fanOut: file.fanOut,
      content: text.slice(0, MAX_FILE_SNIPPET_CHARS),
    };
  });
}
