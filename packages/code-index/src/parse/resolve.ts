import type { FileAnalysis, ImportRef } from "./types";

const RESOLVE_EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/index.jsx",
];

export type DependencyEdge = {
  sourcePath: string;
  targetPath?: string;
  externalName?: string;
  kind: ImportRef["kind"];
  line?: number;
  typeOnly: boolean;
  resolution: "resolved" | "external" | "unresolved";
};

function isRelativeSpecifier(specifier: string): boolean {
  return specifier.startsWith("./") || specifier.startsWith("../") || specifier.startsWith("/");
}

function joinRelative(fromDir: string, specifier: string): string {
  const parts = `${fromDir}/${specifier}`.split("/");
  const out: string[] = [];
  for (const p of parts) {
    if (p === "" || p === ".") continue;
    if (p === "..") {
      out.pop();
    } else {
      out.push(p);
    }
  }
  return out.join("/");
}

function resolveRelative(
  fromPath: string,
  specifier: string,
  allPaths: Set<string>,
): string | null {
  const dir = fromPath.includes("/") ? fromPath.slice(0, fromPath.lastIndexOf("/")) : "";
  const base = joinRelative(dir, specifier.replace(/^\//, ""));
  for (const ext of RESOLVE_EXTENSIONS) {
    const candidate = `${base}${ext}`;
    if (allPaths.has(candidate)) return candidate;
  }
  return null;
}

function isPackageSpecifier(specifier: string): boolean {
  if (isRelativeSpecifier(specifier)) return false;
  if (specifier.startsWith("@") || /^[\w@.-]+$/.test(specifier.split("/")[0] ?? "")) {
    return true;
  }
  return !specifier.startsWith(".");
}

export function resolveImports(
  files: Map<string, FileAnalysis>,
  allPaths: Set<string>,
): DependencyEdge[] {
  const edges: DependencyEdge[] = [];

  for (const [sourcePath, analysis] of files) {
    for (const imp of analysis.imports) {
      const typeOnly = Boolean(imp.typeOnly);
      const base = {
        sourcePath,
        kind: imp.kind,
        typeOnly,
        ...(imp.line !== undefined ? { line: imp.line } : {}),
      };

      if (isPackageSpecifier(imp.specifier)) {
        edges.push({
          ...base,
          externalName: imp.specifier,
          resolution: "external",
        });
        continue;
      }

      if (isRelativeSpecifier(imp.specifier)) {
        const target = resolveRelative(sourcePath, imp.specifier, allPaths);
        if (target) {
          edges.push({
            ...base,
            targetPath: target,
            resolution: "resolved",
          });
        } else {
          edges.push({
            ...base,
            resolution: "unresolved",
          });
        }
        continue;
      }

      edges.push({
        ...base,
        externalName: imp.specifier,
        resolution: "external",
      });
    }
  }

  return edges;
}
