# Architecture

## Server

Pure functions decide, and services carry out the effects in an order you can read.

| Location                   | Holds                                                                |
| -------------------------- | -------------------------------------------------------------------- |
| `api-data/<resource>/`     | One route with its router, validation, service, DAO, utils and tests |
| `services/<name>-service/` | One service with its helpers and tests                               |
| `stores/`                  | Mutable runtime state                                                |
| `adapters/`                | Inbound protocols, with `api-integration/`                           |
| `lib/`                     | Self-contained libraries, eg: `time-core`                            |

Files are named `name.role.ts`:

- `.router.ts` and `.controller.ts` map requests to service calls, `.validation.ts` and `.middleware.ts` guard them.
- `.service.ts` and `.dao.ts` have the effects.
- `.utils.ts` and `.parser.ts` are pure: state, settings and time are passed in.

**Data has one owner.** The rundown owns its entries, groups and custom fields. Other slices (excel, sheets, report, MCP, integrations) go through its service or DAO.

**Handlers in `/data` throw.** Each slice declares its errors in `<resource>.errors.ts` (projects in `services/project-service`, custom fields with the rundown), extending a category from `middleware/errors.ts`, and `errorHandler.ts` maps the category to a status. The domain never sees HTTP statuses.

**Only the runtime service writes runtime state.** `stores/runtimeState` is the state machine, `tickingTimer` only ticks, and `runtime.service` starts it. The `broadcastResult` decorator is the only place which schedules the next boundary.

Some routers read `DataProvider` directly. Don't copy them.

## Client

- `common/api` is HTTP transport, and `common/hooks-query` the queries and mutations. The mutations of a rundown are in `common/hooks/useEntryAction.ts`. TanStack Query owns server state: no other caches, except the runtime, which the socket writes to `common/stores/runtime.ts`.
- `features` are product capabilities, `views` are routes, and `common` is what several features use.

### Rundown data

- Editing surfaces mount `RundownScopeProvider`, and read data, selection and actions from it. Surfaces which only follow the show use the `useLoaded*` hooks. Playback applies only when the scope `isLoaded`.
- With more than one scope on screen, only the one which owns the keyboard (`useIsActiveRundownScope`) handles shortcuts or moves the focus. Any focus inside a scope gives it the keyboard, also when code moves it, so an effect which moves the focus first checks `useReadIsActiveRundownScope()`.
- A mutation finds its cache key from the rundown ID it was sent with, never from the current scope.
- Rows of virtualised lists get their entry as props. A query hook in a row refetches the rundown on each mount.

### React

Components which call `useEffectEvent`, directly or through Mantine hooks such as `useHotkeys`, `useWindowEvent` or `useClickOutside`, are plain functions, never `memo` or `forwardRef`. React 19 production builds would keep their first handlers. Use `'use memo'` there.

### Navigation

- To add a view: `views/viewComponents.tsx`, a route in `AppRouter.tsx`, and its menu row with `onPrepare`, which only loads code. A view behind a PIN goes through `protectedView`.
- Views load with `loadableView`, never `lazy()`: the router navigates in a transition, so a shared Suspense boundary keeps the previous view frozen, and one per view holds its fallback for at least 300ms.
- `EditorShell` uses the style classes of the editor. Renaming one there breaks it without an error.

### Display views

- A view lives in its own folder and never imports from another. `<view>.options.ts` declares its options, defaults and URL parsing.
- What must be the same in every view has one owner: how it looks in `views/common`, and rules which hooks and stores also need in `common`. A shared component doesn't know which view it is in.
- **The CSS is a contract with users.** On timer, backstage, countdown, studio and info, the global classes, the nesting and the `--*-override` variables change only in a major, with a release note.
- New elements which can be styled use BEM classes under the view's block.
- A new `--*-override` variable has its default in `theme/_viewerDefs.scss`, and is listed in the server's `bundle/bundledCss.ts`.

## Shared packages

`ontime-types` holds contracts, and `ontime-utils` pure logic which client and server both use. A helper for one feature stays with that feature.
