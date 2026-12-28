import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/ui-gallery/")({
  validateSearch: (search: Record<string, unknown>) => ({
    collapsed: search.collapsed === true || search.collapsed === "1" || search.collapsed === "true",
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/ui-gallery/overview",
      search: { collapsed: Boolean(search.collapsed), customize: undefined },
    });
  },
});
