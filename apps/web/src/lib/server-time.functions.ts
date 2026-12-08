import { getServerTime } from "@gitzmo/core";
import { createServerFn } from "@tanstack/react-start";

/** Server clock for the shell time pill (mirrors GET /v1/server-time). */
export const fetchServerTime = createServerFn({ method: "GET" }).handler(async () => {
  return getServerTime();
});
