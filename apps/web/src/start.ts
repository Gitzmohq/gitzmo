import {
  type CustomFetch,
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from "@tanstack/react-start";
import { fetchServerFnStrict } from "#/lib/server-fn-fetch";

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

/** Reject Cloudflare-style JSON error responses instead of returning them as data. */
const strictServerFnClientMiddleware = createMiddleware({ type: "function" }).client(
  async ({ next }) => {
    const customFetch: CustomFetch = (input, init) => fetchServerFnStrict(input, init);
    return next({ fetch: customFetch });
  },
);

export const startInstance = createStart(() => ({
  requestMiddleware: [csrfMiddleware],
  functionMiddleware: [strictServerFnClientMiddleware],
}));
