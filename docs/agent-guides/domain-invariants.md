# Ontime domain invariants

Load only for touched domains. Add only stable, recurring invariants; not one-off bugs.

Behaviour specs (rundown lists, teleprompter, reports, projects, roll, custom fields, delays, offset reset, timers) are kept outside this repo. Read the relevant one from your Home Repo's `specs/` before changing that behaviour.

## Rundowns and entries

- Keep `entries`, `order`, `flatOrder` normalised.
- The project file stores only user input: saving leaves out what processing derives (delay, gap, day offset, parents, group times, `flatOrder`), and loading derives it again. Every commit processes the rundown. Clients, the runtime and MCP read the processed rundown.
- Keep group membership, group entry lists, child `parent` references consistent.
- Preserve entry identity and supported types across patch, clone, group, ungroup, reorder.
- Distinguish loaded vs background rundown. Prefer explicit rundown ID over global current state.
- No caller-owned rundown mutation unless explicitly contracted.
- Revisions mark change: a rundown revision advances on every commit. An entry revision advances
  when its fields are edited (patch, swap, renumber, apply delay); structural moves (reorder, group,
  ungroup) only advance the rundown revision. Delays carry no revision. Optimistic client edits apply
  the same bump the server does, so an unchanged entry keeps its identity.

## Translations

- English (`langEn`) is the only complete language. The others may lack texts, which show in English: a new text only needs English to ship.
- The languages Ontime ships are changed in this repo, not by users. A project has one language of its own, `custom`, which stores only what is not English.
- A language is a view parameter (`lang`), the project only has the default. It is the only parameter which stays when navigating to another view.
- Name the item of a rundown in a view text only when needed: words for "event" translate poorly. A state has one word in every view.
- Keep the view texts few and short, so that the data stands out. "Live", "On air" and "Over / under" are terms of the trade and stay in English in the western languages.

## Persistence, realtime, cache

- No partial commit on failure.
- Preserve revision/transaction semantics for loaded and background rundowns.
- Persist before websocket refetches, runtime updates, integration notifications, or cache assumptions.
- Notify only invalidated consumers; never leave client cache stale.
- Every commit and load gives the loaded rundown a new `entries` object, and readers may key caches on it (eg: the rundown router's response body). Never edit the loaded rundown's entries in place.
- Avoid duplicate listeners, notifications, invalidations, lifecycle effects.
- Reconnect/refetch must converge on authoritative state.
- Align query keys and websocket refetch keys with the changed resource.
- Whether the previous session ended cleanly is answered only by the app state service (`startSession`); only a crash or a power loss is unclean, a container stop is not. Do not infer it from logs or other files.
- Report every committed write through `notifyChange()` (`services/change-service`), never `sendRefetch()` directly. It sends each refetch once at the end of the event loop, after the caller has replied. Routers never write to `DataProvider`.
- Writers report changes and never call their consumers. Consumers that must stay in step with the data listen with `onChange()` and run in the same call as the write: the runtime reconciles on every change to the loaded rundown, reading it itself, and owns the stop/hot-reload decision.
- Runtime store keys are state: clients ignore a patch equal to what they hold and receive the whole store on connect. A command which must take effect when repeated changes the state, eg: a new timestamp.

## Timers

Use temporal values by meaning: `Instant` for epoch time, `TimeOfDay` for local time since midnight, `Duration` for elapsed time, `Day` for calendar offsets. Convert through `timeCore`; never interchange as raw numbers.

The runtime's timer base (when playback, the event and the group started, when it paused, time given) is kept and saved as instants, with the offset reset baseline beside it; every value that changes each tick follows from it and the clock. Times of day in the store are derived from it, never the source. Measure time between instants on the local wall clock (`timeCore.wallTimeSince`), so a DST change keeps the planned times.

A runtime command or tick has one instant, and every transition it makes uses it. A public `RuntimeService` command takes it as its last parameter, which defaults to `timeCore.now()`; the tick passes its own. The passed instant is named `at`, since it may be in the past (eg: play-next starts at the previous end); `now` is kept for reading the clock. `runtimeState` transitions and the runtime utils take the instant and never read the clock; the server lint enforces it.

Active work: [runtimeState time-core migration](../migrations/runtime-state-time-core.md).

Use `getDelayedStart()` and `getDelayedEnd()` from `ontime-utils` for delayed times.

When relevant, cover interactions among:

- midnight/day offsets;
- linked events/gaps;
- delays/skipped entries;
- count-to-end;
- offset resets (absolute and relative offsets);
- warning, danger, finish, roll, end-action transitions;
- loaded/next-event state.

Pass time/state explicitly to keep rules deterministic and unit-testable.

Runtime state owns roll transitions: it decides what loads and starts, the runtime service only reports what happened.

The roll spec is kept outside this repo. Read it from your Home Repo's `specs/roll.md` before changing roll, and update it, and the tests it names, with any change to roll behaviour.

## Lifecycle events

- Playback cycles (load, start, finish, phases, pause, stop) reach reports and automations once each, in the order they happened, after the runtime has committed its state. They are never merged, unlike data changes.
- Each cycle carries the state it concerns, eg: a finish carries the event which finished; the event a load or stop replaces travels as `unloaded`.

## Imports and migrations

- Treat project files, spreadsheets, custom fields, migrated data as untrusted.
- Preserve fields the import/migration does not own.
- Validate/parse into the current model before runtime logic.
- Never parse or write a project from a newer minor or major version: the parser drops what it does not know.
- What exports must import: a write which adds a file to a project goes through `assertFileFits()`.
- Avoid source mutation; test round trips and non-mutation when preservation matters.
