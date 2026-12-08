import type { Plugin } from "vite";
import { installQuietClientAbortLogging } from "../lib/quiet-client-aborts.ts";

/** Dev-server plugin: keep TanStack Start client-abort noise out of the terminal. */
export function quietClientAbortsPlugin(): Plugin {
  let restore: (() => void) | undefined;
  return {
    name: "gitzmo:quiet-client-aborts",
    apply: "serve",
    configureServer() {
      restore?.();
      restore = installQuietClientAbortLogging();
    },
    buildEnd() {
      restore?.();
      restore = undefined;
    },
  };
}
