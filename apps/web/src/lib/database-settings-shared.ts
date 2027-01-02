/** Pure helpers for database settings UI (safe to import from tests/client). */

export function manualDatabaseUrlCommand(urlPlaceholder = "<postgres-url>"): string {
  return [
    "# From the Gitzmo checkout on the host",
    "cd /opt/gitzmo   # or your install path",
    `pnpm gitzmo setup --db=external --database-url='${urlPlaceholder}' --no-start -y`,
    "docker compose up -d --build migrate web api worker",
    "",
    "# Or edit DATABASE_URL in .env, then recreate services:",
    "docker compose up -d --build migrate web api worker",
  ].join("\n");
}
