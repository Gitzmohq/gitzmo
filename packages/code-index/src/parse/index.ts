import { detectLanguage } from "./detect";
import { parseGo, parseJava, parseKotlin, parsePython, parseRust } from "./languages";
import type { FileAnalysis } from "./types";
import { parseTypeScriptLike } from "./typescript";

export { detectLanguage } from "./detect";
export type { DependencyEdge } from "./resolve";
export { resolveImports } from "./resolve";
export type { FileAnalysis, ImportKind, ImportRef } from "./types";

export function parseSource(filePath: string, content: string): FileAnalysis | null {
  const language = detectLanguage(filePath);
  if (!language) return null;

  switch (language) {
    case "ts":
    case "tsx":
    case "js":
    case "jsx":
      return parseTypeScriptLike(content, language, filePath);
    case "python":
      return parsePython(content);
    case "go":
      return parseGo(content);
    case "java":
      return parseJava(content);
    case "kotlin":
      return parseKotlin(content);
    case "rust":
      return parseRust(content);
    default:
      return null;
  }
}
