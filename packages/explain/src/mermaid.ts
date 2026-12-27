/**
 * Lightweight Mermaid validation for architecture explanations.
 * Rejects obviously unsafe / invalid diagrams before persistence.
 */

const FORBIDDEN = [
  /<script/i,
  /javascript:/i,
  /on\w+\s*=/i,
  /&#/,
];

export function validateMermaidDiagram(source: string | null | undefined): string | null {
  if (!source?.trim()) return null;
  const trimmed = source.trim();
  if (!/^(flowchart|graph)\s/i.test(trimmed)) {
    return null;
  }
  if (trimmed.length > 20_000) {
    return null;
  }
  for (const pattern of FORBIDDEN) {
    if (pattern.test(trimmed)) return null;
  }
  // Require at least one edge or node declaration beyond the header.
  const body = trimmed.split("\n").slice(1).join("\n");
  if (!body.trim()) return null;
  return trimmed;
}
