const EXT_TO_LANG: Record<string, string> = {
  ".ts": "ts",
  ".tsx": "tsx",
  ".js": "js",
  ".jsx": "jsx",
  ".mjs": "js",
  ".cjs": "js",
  ".py": "python",
  ".go": "go",
  ".java": "java",
  ".kt": "kotlin",
  ".kts": "kotlin",
  ".rs": "rust",
};

export type DetectedLanguage =
  | "ts"
  | "tsx"
  | "js"
  | "jsx"
  | "python"
  | "go"
  | "java"
  | "kotlin"
  | "rust"
  | null;

export function detectLanguage(filePath: string): DetectedLanguage {
  const base = filePath.replace(/\\/g, "/");
  const dot = base.lastIndexOf(".");
  if (dot < 0) return null;
  const ext = base.slice(dot).toLowerCase();
  const lang = EXT_TO_LANG[ext];
  if (!lang) return null;
  return lang as DetectedLanguage;
}
