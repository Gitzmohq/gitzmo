import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { quietClientAbortsPlugin } from "./src/vite-plugins/quiet-client-aborts.ts";

const monorepoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/**
 * Load root `.env` into process.env for SSR/auth.
 * Vite/dotenv handle values containing `&` without shell sourcing.
 */
function loadRootEnv(mode: string) {
  const loaded = loadEnv(mode, monorepoRoot, "");
  for (const [key, value] of Object.entries(loaded)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

const config = defineConfig(({ mode }) => {
  loadRootEnv(mode);
  return {
    envDir: monorepoRoot,
    resolve: { tsconfigPaths: true },
    plugins: [quietClientAbortsPlugin(), tanstackStart(), viteReact(), tailwindcss()],
  };
});

export default config;
