import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { DefaultErrorComponent } from "#/components/shell/default-error";

export const Route = createFileRoute("/ui-gallery/error")({
  validateSearch: (search: Record<string, unknown>) => ({
    theme: search.theme === "dark" || search.theme === "light" ? search.theme : undefined,
  }),
  component: UiGalleryErrorPage,
});

function UiGalleryErrorPage() {
  const { theme } = Route.useSearch();

  useEffect(() => {
    if (!theme) return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  return (
    <DefaultErrorComponent
      error={new Error("Cannot read properties of undefined (reading 'state')")}
      reset={() => {
        window.location.assign("/ui-gallery/overview");
      }}
    />
  );
}
