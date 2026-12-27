/**
 * Lightweight regex parsers for non-TypeScript languages.
 * Tree-sitter WASM parsers can replace these later for accuracy.
 */
import type { FileAnalysis, ImportRef } from "./types";

function countLoc(content: string): number {
  let count = 0;
  for (const line of content.split(/\r?\n/)) {
    if (line.trim().length > 0) count += 1;
  }
  return count;
}

function heuristicComplexity(content: string, extraKeywords: RegExp): number {
  let decisions = 0;
  const patterns = [
    /\bif\b/g,
    /\belif\b/g,
    /\bfor\b/g,
    /\bwhile\b/g,
    /\bcase\b/g,
    /\bcatch\b/g,
    /&&/g,
    /\|\|/g,
    extraKeywords,
  ];
  for (const re of patterns) {
    const matches = content.match(re);
    if (matches) decisions += matches.length;
  }
  return 1 + decisions;
}

function countFunctionsHeuristic(content: string, patterns: RegExp[]): number {
  let total = 0;
  for (const re of patterns) {
    const matches = content.match(re);
    if (matches) total += matches.length;
  }
  return total;
}

export function parsePython(content: string): FileAnalysis {
  const imports: ImportRef[] = [];
  const exports: string[] = [];
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const lineNum = i + 1;
    const importMatch = line.match(/^\s*(?:from\s+(\S+)\s+import|import\s+(.+))/);
    if (importMatch) {
      const specifier = (importMatch[1] ?? importMatch[2]?.split(",")[0]?.trim()) || "";
      if (specifier) {
        imports.push({ specifier, line: lineNum, typeOnly: false, kind: "import" });
      }
    }
    const exportMatch = line.match(/^__all__\s*=\s*\[([^\]]*)\]/);
    if (exportMatch?.[1]) {
      for (const part of exportMatch[1].split(",")) {
        const name = part.replace(/["'\s]/g, "");
        if (name) exports.push(name);
      }
    }
  }
  return {
    language: "python",
    imports,
    exports,
    loc: countLoc(content),
    functionCount: countFunctionsHeuristic(content, [/^\s*def\s+\w+/gm]),
    cyclomaticComplexity: heuristicComplexity(content, /\belif\b/g),
  };
}

export function parseGo(content: string): FileAnalysis {
  const imports: ImportRef[] = [];
  const exports: string[] = [];
  for (const match of content.matchAll(/^func\s+([A-Z]\w*)/gm)) {
    if (match[1]) exports.push(match[1]);
  }
  const importBlock = content.match(/import\s*\(([\s\S]*?)\)/);
  if (importBlock?.[1]) {
    for (const line of importBlock[1].split("\n")) {
      const spec = line.match(/"([^"]+)"/);
      if (spec?.[1]) imports.push({ specifier: spec[1], typeOnly: false, kind: "import" });
    }
  }
  const singleImports = content.matchAll(/import\s+"([^"]+)"/g);
  for (const sm of singleImports) {
    if (sm[1]) imports.push({ specifier: sm[1], typeOnly: false, kind: "import" });
  }
  return {
    language: "go",
    imports,
    exports,
    loc: countLoc(content),
    functionCount: countFunctionsHeuristic(content, [/func\s+/g]),
    cyclomaticComplexity: heuristicComplexity(content, /\bswitch\b/g),
  };
}

export function parseJava(content: string): FileAnalysis {
  const imports: ImportRef[] = [];
  for (const m of content.matchAll(/import\s+(?:static\s+)?([\w.]+);/g)) {
    if (m[1]) imports.push({ specifier: m[1], typeOnly: false, kind: "import" });
  }
  const exports: string[] = [];
  for (const m of content.matchAll(/public\s+(?:class|interface|enum)\s+(\w+)/g)) {
    if (m[1]) exports.push(m[1]);
  }
  return {
    language: "java",
    imports,
    exports,
    loc: countLoc(content),
    functionCount: countFunctionsHeuristic(content, [
      /(?:public|private|protected)[\s\w<>[\]]+\s+\w+\s*\(/g,
    ]),
    cyclomaticComplexity: heuristicComplexity(content, /\bswitch\b/g),
  };
}

export function parseKotlin(content: string): FileAnalysis {
  const imports: ImportRef[] = [];
  for (const m of content.matchAll(/import\s+([\w.]+)/g)) {
    if (m[1]) imports.push({ specifier: m[1], typeOnly: false, kind: "import" });
  }
  const exports: string[] = [];
  return {
    language: "kotlin",
    imports,
    exports,
    loc: countLoc(content),
    functionCount: countFunctionsHeuristic(content, [/fun\s+\w+/g]),
    cyclomaticComplexity: heuristicComplexity(content, /\bwhen\b/g),
  };
}

export function parseRust(content: string): FileAnalysis {
  const imports: ImportRef[] = [];
  for (const m of content.matchAll(/use\s+([^;]+);/g)) {
    const spec = m[1]?.trim();
    if (spec) imports.push({ specifier: spec, typeOnly: false, kind: "import" });
  }
  const exports: string[] = [];
  for (const m of content.matchAll(/pub\s+(?:fn|struct|enum|mod)\s+(\w+)/g)) {
    if (m[1]) exports.push(m[1]);
  }
  return {
    language: "rust",
    imports,
    exports,
    loc: countLoc(content),
    functionCount: countFunctionsHeuristic(content, [/fn\s+\w+/g]),
    cyclomaticComplexity: heuristicComplexity(content, /\bmatch\b/g),
  };
}
