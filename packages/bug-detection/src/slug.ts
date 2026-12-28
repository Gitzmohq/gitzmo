/** URL-safe kebab slug unique within an org/repo. */
export function slugifyBugTitle(title: string, fallback = "bug"): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base.length > 0 ? base : fallback;
}

export function uniqueSlug(desired: string, existing: Set<string>): string {
  let candidate = desired;
  let n = 2;
  while (existing.has(candidate)) {
    candidate = `${desired}-${n}`;
    n += 1;
  }
  existing.add(candidate);
  return candidate;
}
