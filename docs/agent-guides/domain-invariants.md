# Domain invariants

How the code keeps the data and the show right. What Ontime promises its users is in the specs, in your Home Repo's `specs/`. Read the relevant one before changing behaviour, and update it when what it promises changes.

## Rundowns

- The project file stores only user input. Delay, gap, day offset, parents, group times and `flatOrder` are derived on load and on every commit. Clients, the runtime and MCP read the processed rundown.
- Name the rundown by its ID. The loaded one is not always the one being edited.
- A rundown's revision advances on every commit. An entry's revision advances when its fields are edited, not when it moves. Delays have none. Optimistic edits in the client apply the same bump, so an unchanged entry keeps its identity.
- Every commit and load gives the loaded rundown a new `entries` object, and readers key caches on it. Never edit its entries in place.

## Saving and realtime

- A commit happens whole or not at all, and is in memory before anyone is told. The file is written a few seconds later, so read the loaded project through `getFileToRead()`, which saves it first.
- Report every committed write through `notifyChange()` in `services/change-service`, never `sendRefetch()`. It sends each refetch once, after the caller has replied. Only the warning from Ontime Cloud calls `sendRefetch()`, as it is not stored. Routers never write to `DataProvider`.
- Writers never call their consumers. What must stay in step with the data listens with `onChange()`, and runs in the same call as the write. This is how the runtime decides on a stop or a hot reload.
- Runtime store keys are state: clients ignore a patch equal to what they hold, and get the whole store on connect. A command which must work when repeated has to change the state, eg: with a new timestamp.
- Only the app state service (`startSession`) knows if the last session ended cleanly. A container stop is clean, a crash or a power loss isn't.

## Time

- Use the type which says what a value is: `Instant` for epoch time, `TimeOfDay` for local time since midnight, `Duration` for elapsed time, `Day` for calendar offsets. Convert them through `timeCore`.
- The runtime keeps and saves when things started as instants. Everything which changes with each tick follows from those and the clock.
- Measure between instants on the wall clock (`timeCore.wallTimeSince`), so a daylight saving change keeps the planned times.
- A command or tick has one instant, passed down as `at`, and every transition it makes uses it. `runtimeState` and the runtime utils never read the clock, and the linter checks it.
- Delayed times come from `getDelayedStart()` and `getDelayedEnd()`.
- Runtime state decides what Roll loads and starts. The runtime service only reports it.

## Lifecycle events

- Load, start, finish, phases, pause and stop reach reports and automations once each, in order, after the state is committed. Unlike data changes, they are never merged.
- An event carries the state it is about. What a load or stop replaces travels as `unloaded`.

## Untrusted data

- Project files, spreadsheets, custom HTML and CSS, request bodies, socket messages and third-party responses are untrusted. Parse them once, where they enter, and trust the types after that.
- Never parse or write a project from a newer minor or major version: the parser drops what it doesn't know.
- What exports must import: a write which adds a file to a project goes through `assertFileFits()`.
- Paths go through the existing file helpers, and URLs through `URL`. Never log or return tokens, passwords, internal paths or project content.

## Translations

Add a new text to every language Ontime ships. A missing one shows in English, which is a fallback and not a reason to leave it out.
