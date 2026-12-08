export type DiffFile = {
  path: string;
  patch?: string;
  status?: string;
};

const DEFAULT_MAX_CHARS = 24_000;

/**
 * Split PR files into prompt-sized chunks so large diffs stay within context limits.
 * Prefers keeping whole files together; splits a single oversized patch by lines.
 */
export function chunkDiffFiles(files: DiffFile[], options?: { maxChars?: number }): DiffFile[][] {
  const maxChars = options?.maxChars ?? DEFAULT_MAX_CHARS;
  const chunks: DiffFile[][] = [];
  let current: DiffFile[] = [];
  let currentSize = 0;

  const flush = () => {
    if (current.length) {
      chunks.push(current);
      current = [];
      currentSize = 0;
    }
  };

  for (const file of files) {
    const patch = file.patch ?? "";
    const size = file.path.length + patch.length + 32;
    if (size > maxChars) {
      flush();
      const lines = patch.split("\n");
      let part: string[] = [];
      let partSize = 0;
      let partIndex = 0;
      for (const line of lines) {
        if (partSize + line.length + 1 > maxChars && part.length) {
          chunks.push([
            {
              path: `${file.path}#part${partIndex + 1}`,
              patch: part.join("\n"),
              status: file.status,
            },
          ]);
          partIndex += 1;
          part = [];
          partSize = 0;
        }
        part.push(line);
        partSize += line.length + 1;
      }
      if (part.length) {
        chunks.push([
          {
            path: partIndex === 0 ? file.path : `${file.path}#part${partIndex + 1}`,
            patch: part.join("\n"),
            status: file.status,
          },
        ]);
      }
      continue;
    }

    if (currentSize + size > maxChars) flush();
    current.push(file);
    currentSize += size;
  }

  flush();
  return chunks.length ? chunks : [[]];
}

export function formatDiffChunk(files: DiffFile[]): string {
  if (!files.length) return "(no file patches)";
  return files
    .map((file) => {
      const header = `--- ${file.path}${file.status ? ` (${file.status})` : ""}`;
      return `${header}\n${file.patch ?? "(binary or empty patch)"}`;
    })
    .join("\n\n");
}
