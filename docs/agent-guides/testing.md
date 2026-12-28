# Testing

Test a rule at the lowest level which can prove it. Every bug fix has a test which fails without it.

## Server

- `*.integration.test.ts` uses `startTestServer()` from `apps/server/src/__tests__/testServer.ts`. It runs the real server on a free port. `stop()` is a clean shutdown, and starting again is an app restart.
- Pass `{ dataDir: await createDataDir() }` to run a second server beside the first.
- In integration tests, mock only what leaves the server, never Ontime modules. Many unit tests still mock Ontime modules: prefer the real ones in new tests.
- Shared projects, restore points and snapshots are in the [fixtures](../../apps/server/src/__tests__/fixtures/README.md).
- Each test file gets its own data folder through `ONTIME_DATA`. Never touch the user's real one.

## Client

Test files share module state (`isolate: false`). A `vi.mock` of a module which another file loads leaks, depending on the order. Prefer `vi.spyOn` and real stores.

## End to end

- Playwright is for key journeys which lower levels can't prove.
- Import `test` and `expect` from `e2e/tests/fixtures/override`. It fails on page errors and on requests outside the base URL.
- Specs share one server: leave its timers, playback and settings as you found them. The password spec has its own.
- Every spec also runs below a prefix, in `chromium-prefixed`. Use relative paths, like `page.goto('editor')`: a leading `/` escapes the prefix.
- Outside CI, Playwright reuses a server which is already running on port 4001. Stop yours first, as the tests would change its project.
