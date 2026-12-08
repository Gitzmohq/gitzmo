# Contributing to Gitzmo

Thanks for helping build Gitzmo.

## CLA

All contributors must sign the [Contributor License Agreement](./CLA.md) via CLA Assistant on pull requests. A DCO alone is not accepted: the CLA grants relicensing rights needed for the open-core model (`LICENSE.md` + `LICENSE_PROPRIETARY`).

Reply on the PR with:

```text
I have read the CLA Document and I hereby sign the CLA
```

## Development

Requirements: Node.js 22.12+, pnpm 10.

```bash
pnpm install
pnpm dev:web
```

Useful scripts:

- `pnpm lint` — Biome
- `pnpm typecheck` — TypeScript across the workspace
- `pnpm build` — Turbo build
- `pnpm check` — lint + typecheck + build

## Monorepo rules

- Packages use the `@gitzmo/*` scope.
- `apps/` and `packages/` must never import from `proprietary/`.
- Prefer shared logic in `packages/core` so web, API, MCP, and worker stay aligned.
- Pin Beta/RC dependencies exactly (UI SDK, TanStack DB when added).

## Pull requests

- Keep changes focused.
- Include a short summary of what you changed and how you tested it.
- Do not commit secrets. Use `.env.example` as the template.
