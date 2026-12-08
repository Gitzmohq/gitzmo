/** Minimal glob matcher for review ignore paths (`*`, `**`, `?`). */
export function globToRegExp(pattern: string): RegExp {
  let regex = "^";
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern.charAt(i);
    if (char === "*") {
      if (pattern.charAt(i + 1) === "*") {
        regex += ".*";
        i += 1;
        if (pattern.charAt(i + 1) === "/") i += 1;
      } else {
        regex += "[^/]*";
      }
    } else if (char === "?") {
      regex += "[^/]";
    } else if (".$^+()[]{}|\\".includes(char)) {
      regex += `\\${char}`;
    } else {
      regex += char;
    }
  }
  regex += "$";
  return new RegExp(regex);
}

export function pathMatchesAnyGlob(path: string, patterns: string[]): boolean {
  const normalized = path.replace(/^\.\//, "");
  return patterns.some((pattern) => {
    const trimmed = pattern.trim();
    if (!trimmed) return false;
    return globToRegExp(trimmed).test(normalized);
  });
}

export function filterIgnoredFiles<T extends { path: string }>(
  files: T[],
  ignorePaths: string[],
): T[] {
  if (!ignorePaths.length) return files;
  return files.filter((file) => !pathMatchesAnyGlob(file.path, ignorePaths));
}

export const DEFAULT_IGNORE_PATHS = [
  "**/pnpm-lock.yaml",
  "**/package-lock.json",
  "**/yarn.lock",
  "**/*.generated.*",
  "**/dist/**",
  "**/build/**",
];
