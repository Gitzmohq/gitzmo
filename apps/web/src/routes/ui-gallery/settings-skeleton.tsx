import { createFileRoute } from "@tanstack/react-router";
import { SettingsPageSkeleton } from "#/components/shell/route-skeletons";
import { UiGallerySettingsShell } from "#/components/shell/ui-gallery-settings-shell";

export const Route = createFileRoute("/ui-gallery/settings-skeleton")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  component: UiGallerySettingsSkeletonPage,
});

function UiGallerySettingsSkeletonPage() {
  return (
    <UiGallerySettingsShell>
      <SettingsPageSkeleton
        title="AI"
        description="Bring-your-own-key provider settings for AI pull request reviews."
      />
    </UiGallerySettingsShell>
  );
}
