import { organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import { ac, roles } from "./access";

export function createGitzmoAuthClient(baseURL?: string) {
  return createAuthClient({
    baseURL,
    plugins: [
      organizationClient({
        ac,
        roles,
      }),
    ],
  });
}

export type GitzmoAuthClient = ReturnType<typeof createGitzmoAuthClient>;
