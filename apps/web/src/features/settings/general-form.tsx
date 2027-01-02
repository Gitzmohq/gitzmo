import { useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { useRef, useState, useTransition } from "react";
import { authClient } from "#/lib/auth-browser";
import { invalidateOrganizationCache } from "#/lib/route-data-cache";
import {
  validateWorkspaceLogoUpload,
  WORKSPACE_LOGO_ACCEPT,
  WORKSPACE_LOGO_MAX_BYTES,
} from "#/lib/workspace-logo";
import { removeWorkspaceLogo, saveWorkspaceLogo } from "#/lib/workspace-logo.functions";

function readFileAsBase64(file: File): Promise<{ dataBase64: string; byteSize: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the selected file."));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const comma = result.indexOf(",");
      const dataBase64 = comma >= 0 ? result.slice(comma + 1) : result;
      resolve({ dataBase64, byteSize: file.size });
    };
    reader.readAsDataURL(file);
  });
}

export function GeneralForm(props: {
  organizationId: string;
  organizationSlug: string;
  name: string;
  slug: string;
  logo?: string | null;
  canEdit: boolean;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(props.name);
  const [logoUrl, setLogoUrl] = useState<string | null>(props.logo ?? null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [logoPending, startLogoTransition] = useTransition();

  const refreshShell = async () => {
    invalidateOrganizationCache(props.organizationSlug);
    await router.invalidate();
  };

  return (
    <div className="stack-form">
      <form
        className="stack-form"
        onSubmit={(event) => {
          event.preventDefault();
          if (!props.canEdit) return;
          setMessage(null);
          startTransition(async () => {
            const result = await authClient.organization.update({
              data: { name },
              organizationId: props.organizationId,
            });
            if (result.error) {
              setMessage(result.error.message || "Update failed");
              return;
            }
            invalidateOrganizationCache(props.organizationSlug);
            setMessage("Saved");
            await router.invalidate();
          });
        }}
      >
        <label className="field" htmlFor="settings-org-name">
          <span>Name</span>
          <input
            id="settings-org-name"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            disabled={!props.canEdit || pending}
            required
          />
        </label>
        <label className="field" htmlFor="settings-org-slug">
          <span>Slug</span>
          <input id="settings-org-slug" value={props.slug} disabled readOnly />
        </label>
        {message ? (
          <p role="status" className="muted">
            {message}
          </p>
        ) : null}
        {props.canEdit ? (
          <Button className="sdk-button" type="submit" disabled={pending || logoPending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        ) : (
          <p className="muted">You need admin or owner permission to edit this organization.</p>
        )}
      </form>

      <div className="workspace-logo-settings">
        <div className="workspace-logo-copy">
          <h3 className="workspace-logo-title">Workspace logo</h3>
          <p className="muted tiny">
            PNG, JPEG, WebP, or GIF up to {Math.round(WORKSPACE_LOGO_MAX_BYTES / 1024)} KB. Shown in
            the sidebar workspace switcher.
          </p>
        </div>
        <div className="workspace-logo-row">
          <span className="workspace-logo-preview" aria-hidden={logoUrl ? undefined : true}>
            {logoUrl ? (
              <img src={logoUrl} alt="" width={40} height={40} />
            ) : (
              <span className="workspace-logo-fallback">
                {props.name.trim().slice(0, 1).toUpperCase() || "G"}
              </span>
            )}
          </span>
          <div className="workspace-logo-actions">
            <input
              ref={fileInputRef}
              id="settings-org-logo"
              type="file"
              accept={WORKSPACE_LOGO_ACCEPT.join(",")}
              hidden
              disabled={!props.canEdit || logoPending}
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file || !props.canEdit) return;
                const validation = validateWorkspaceLogoUpload({
                  contentType: file.type,
                  byteLength: file.size,
                });
                if (!validation.ok) {
                  setMessage(validation.message);
                  return;
                }
                setMessage(null);
                startLogoTransition(async () => {
                  try {
                    const { dataBase64, byteSize } = await readFileAsBase64(file);
                    const result = await saveWorkspaceLogo({
                      data: {
                        orgId: props.organizationId,
                        contentType: validation.contentType,
                        dataBase64,
                        byteSize,
                      },
                    });
                    if (!result.ok) {
                      setMessage(result.message);
                      return;
                    }
                    setLogoUrl(result.logoUrl);
                    setMessage(result.message);
                    await refreshShell();
                  } catch (error) {
                    setMessage(error instanceof Error ? error.message : "Logo upload failed");
                  }
                });
              }}
            />
            {props.canEdit ? (
              <>
                <Button
                  className="sdk-button secondary"
                  type="button"
                  disabled={logoPending || pending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {logoPending ? "Uploading…" : logoUrl ? "Replace logo" : "Upload logo"}
                </Button>
                {logoUrl ? (
                  <Button
                    className="sdk-button secondary"
                    type="button"
                    disabled={logoPending || pending}
                    onClick={() => {
                      setMessage(null);
                      startLogoTransition(async () => {
                        const result = await removeWorkspaceLogo({
                          data: { orgId: props.organizationId },
                        });
                        if (!result.ok) {
                          setMessage(result.message);
                          return;
                        }
                        setLogoUrl(null);
                        setMessage(result.message);
                        await refreshShell();
                      });
                    }}
                  >
                    Remove
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
