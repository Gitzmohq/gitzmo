export const WORKSPACE_LOGO_MAX_BYTES = 512 * 1024;
export const WORKSPACE_LOGO_ACCEPT = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
] as const;

export type WorkspaceLogoContentType = (typeof WORKSPACE_LOGO_ACCEPT)[number];

export function isWorkspaceLogoContentType(value: string): value is WorkspaceLogoContentType {
  return (WORKSPACE_LOGO_ACCEPT as readonly string[]).includes(value);
}

export function workspaceLogoPublicPath(orgId: string, updatedAtMs?: number): string {
  const base = `/api/workspace-logo/${encodeURIComponent(orgId)}`;
  if (!updatedAtMs) return base;
  return `${base}?v=${updatedAtMs}`;
}

export function validateWorkspaceLogoUpload(input: {
  contentType: string;
  byteLength: number;
}): { ok: true; contentType: WorkspaceLogoContentType } | { ok: false; message: string } {
  if (!isWorkspaceLogoContentType(input.contentType)) {
    return {
      ok: false,
      message: "Logo must be a PNG, JPEG, WebP, or GIF image.",
    };
  }
  if (input.byteLength <= 0) {
    return { ok: false, message: "Logo file is empty." };
  }
  if (input.byteLength > WORKSPACE_LOGO_MAX_BYTES) {
    return {
      ok: false,
      message: "Logo must be 512 KB or smaller.",
    };
  }
  return { ok: true, contentType: input.contentType };
}
