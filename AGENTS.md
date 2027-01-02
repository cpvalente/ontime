# Ontime agent guide

What you need to run and change this repo. How to plan, write, test and review, and the specs of how Ontime behaves, are in the Home Repo. Make the smallest maintainable change, and read the code around it first.

## Packages

| Package          | Folder           | Workspace name        |
| ---------------- | ---------------- | --------------------- |
| Client           | `apps/client`    | `ontime-ui`           |
| Server           | `apps/server`    | `ontime-server`       |
| Electron         | `apps/electron`  | `ontime-electron`     |
| Resolver         | `apps/resolver`  | `@getontime/resolver` |
| CLI              | `apps/cli`       | `@getontime/cli`      |
| Shared types     | `packages/types` | `ontime-types`        |
| Shared utilities | `packages/utils` | `ontime-utils`        |

## Commands

Run from the root. [DEVELOPMENT.md](DEVELOPMENT.md) has the setup, Electron and Docker.

```bash
pnpm dev --filter=ontime-ui --filter=ontime-server

pnpm --filter ontime-server test:pipeline <path-to-test>
pnpm --filter <workspace-name> lint
pnpm --filter <workspace-name> typecheck

pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm e2e
```

Start with the focused test. Before a commit, run format, lint, types and unit tests. CI also runs the e2e tests: run them locally only for key flows. Report only results you saw.

Ontime keeps its data in the user's own folder. Set `ONTIME_DATA` to a temporary folder when you run the server.

## Conventions

- Import `ontime-types` and `ontime-utils` from their public entry points. Relative imports in the server end in `.js`.
- Payloads between client and server are typed in `ontime-types`.
- New endpoints validate with zod, through `validateBody` and `validateParams` in `apps/server/src/middleware/validation.ts`.
- Every React `useEffect` has a short comment above it, which says what it keeps in sync.
- Release builds run with `NODE_ENV` unset or `production`. Flag build variants with their own variable, as `build:docker` does with `IS_DOCKER`.
- Log what the server did, or held back, when nothing on screen explains it. Values are fields, never part of the message: `logger.info(LogOrigin.Automation, 'Automation skipped', { reason: 'filters', title })`. Paths which run every second log only failures, once until they recover. Automations are the exception: each one sent or skipped is logged, on every cycle.
- A rule about which code may call or read what is also a lint rule, like the clock reads in `apps/server/.oxlintrc.json`.

## Guides

Read only the one your change needs:

- [Architecture](docs/agent-guides/architecture.md): where code goes in the server and the client, and what display views promise to custom CSS.
- [Domain invariants](docs/agent-guides/domain-invariants.md): rundown data, saving, realtime, time types, lifecycle events, imports.
- [Routing and cloud](docs/agent-guides/routing-and-cloud.md): URLs, the router prefix, what Cloud can't do.
- [Testing](docs/agent-guides/testing.md): test servers, fixtures and traps.
- [Screenshots](e2e/screenshots/README.md): capture the product screenshots.

A guide holds what the code can't show and would be costly to get wrong. Change it when that changes, and keep it short.
