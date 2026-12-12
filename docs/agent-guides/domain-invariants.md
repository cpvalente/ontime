# Ontime domain invariants

Load only for touched domains. Add only stable, recurring invariants; not one-off bugs.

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

## Rundown lists

- Lists scroll on user intent, never on data changes. In Run they follow the live event until the user scrolls or navigates; a new live event or Alt+L follows again. Clicks, selection and edits never scroll.
- Explicit navigation (finder, keyboard, title list) reveals with the smallest scroll, opening a collapsed group first.
- A collapsed group opens only when the selection, or in Run the live event, moves into it. Edits never re-open a group the user collapsed.

## Custom fields

- An option field's value is the option label. New writes take a listed label or empty; loading, importing and resending an entry's current value keep any string, and screens show values off the list rather than hide them.
- Editing options renames values only through explicit old → new pairs and clears values of options which leave the list, in the loaded and background rundowns, like a field key rename.
- An empty custom value is no value: clearing it deletes the entry's key, as removing an option and loading a project do.

## Persistence, realtime, cache

- No partial commit on failure.
- Preserve revision/transaction semantics for loaded and background rundowns.
- Persist before websocket refetches, runtime updates, integration notifications, or cache assumptions.
- Notify only invalidated consumers; never leave client cache stale.
- Avoid duplicate listeners, notifications, invalidations, lifecycle effects.
- Reconnect/refetch must converge on authoritative state.
- Align query keys and websocket refetch keys with the changed resource.
- Whether the previous session ended cleanly is answered only by the app state service (`startSession`); only a crash or a power loss is unclean, a container stop is not. Do not infer it from logs or other files.
- The "show welcome dialog on startup" preference only applies to a healthy restart: a startup which replaced a project that failed to load always tells the first editor.
- A project's `projectId` stays with its file: loading a file without one gives it one and saves it, patches and merges never change it, and a copy made in the app (new, demo, duplicate) gets its own. A restore point's playback names it and resumes only in that project; the point's aux timers outlive a project and resume in any. Every playback change saves a restore point, a stopped one too: test its playback, not its presence, to know whether a show is running.
- Report every committed write through `notifyChange()` (`services/change-service`), never `sendRefetch()` directly. It sends each refetch once at the end of the event loop, after the caller has replied. Routers never write to `DataProvider`.
- Writers report changes and never call their consumers. Consumers that must stay in step with the data listen with `onChange()` and run in the same call as the write: the runtime reconciles on every change to the loaded rundown, reading it itself, and owns the stop/hot-reload decision.
- Runtime store keys are state: clients ignore a patch equal to what they hold and receive the whole store on connect. A command which must take effect when repeated changes the state, eg: a new timestamp.

## Timers

Use temporal values by meaning: `Instant` for epoch time, `TimeOfDay` for local time since midnight, `Duration` for elapsed time, `Day` for calendar offsets. Convert through `timeCore`; never interchange as raw numbers.

The runtime's timer base (when playback, the event and the group started, when it paused, time given) is kept and saved as instants, with the offset reset baseline beside it; every value that changes each tick follows from it and the clock. Times of day in the store are derived from it, never the source. Measure time between instants on the local wall clock (`timeCore.wallTimeSince`), so a DST change keeps the planned times.

A runtime command or tick has one instant, and every transition it makes uses it. A public `RuntimeService` command takes it as its last parameter, which defaults to `timeCore.now()`; the tick passes its own. The passed instant is named `at`, since it may be in the past (eg: play-next starts at the previous end); `now` is kept for reading the clock. `runtimeState` transitions and the runtime utils take the instant and never read the clock; the server lint enforces it.

Pausing gives the running event time, the same as added time: a paused countdown holds and its end moves later. A count-to-end event aims at its planned end plus the time given to it.

Active work: [runtimeState time-core migration](../migrations/runtime-state-time-core.md).

### Delays

A delay entry is an announced change to the plan, not an annotation. An event has three times: planned (published), delayed (planned plus the delay entries before it, what the crew was told) and expected (delayed plus the runtime offset, what will happen).

- A delay moves every later event by its value, on top of any lateness already there, until a gap or a count-to-end event absorbs it.
- The runtime offset is measured from the delayed times, so a delay is never counted twice once playback passes it. Applying a delay changes no expected time and no offset: it only makes the delayed times the planned ones.
- A delay never moves a count-to-end deadline; only time given to the event (added time, pause) does.
- Target, not yet enforced: roll follows the delayed times.

Use `getDelayedStart()` and `getDelayedEnd()` from `ontime-utils` for delayed times. Not yet enforced: roll starts events on their planned times, so while rolling the offset ignores delays.

### Offset reset

The absolute offset always measures from the plan. Roll, hard outs and count-to-end deadlines follow it, and a reset never moves them.

- A reset keeps the absolute offset at that moment as a baseline: the relative offset counts from it, and the schedule after the running event moves by it. With no reset, the relative offset equals the absolute offset.
- A reset changes only the relative offset. Gaps absorb only the offset since the reset: the baseline moves the schedule as a whole.
- Back to plan drops the baseline. A stop, loading an event on another rundown day, or roll finding its place again drops it too.
- The baseline is part of the timer base, so the restore point saves it.

When relevant, cover interactions among:

- midnight/day offsets;
- linked events/gaps;
- delays/skipped entries;
- count-to-end;
- offset resets (absolute and relative offsets);
- warning, danger, finish, roll, end-action transitions;
- loaded/next-event state.

Pass time/state explicitly to keep rules deterministic and unit-testable.

### Roll

Roll is Play plus an automatic advance when an event ends; see the [roll spec](../../apps/spec/roll.md).

- One pure function, `nextRollStep()` in `roll.utils.ts`, decides every roll transition from the schedule; runtime state applies it through Play's own load and start, and the runtime service only reports what happened.
- Switching between Play and Roll never changes the offset; roll from a pause resumes the event as Play would.

## Lifecycle events

- Playback cycles (load, start, finish, phases, pause, stop) reach reports and automations once each, in the order they happened, after the runtime has committed its state. They are never merged, unlike data changes.
- Each cycle carries the state it concerns, eg: a finish carries the event which finished; the event a load or stop replaces travels as `unloaded`.

## Teleprompter

- Every screen counts the same lines: the server cuts the script into rows and screens only size the text. Hiding headings keeps their rows.
- One shared script, shaped only by the project's teleprompter settings, serves controllers, following screens and integrations. Only a local view may read another field. View options change how the script looks, never its lines.
- Skipped events and events without script are not in the script. Every way of naming an event (index, cue, id, loaded) resolves in it.
- Only commands change the transport's mode and speed. Views never assert the shared transport's state when they load or connect, and following views send no commands.
- The reading position is a place in the text, carried through edits; nothing stores an event index or row. Screens derive rows from a sync and the server clock, never by measuring the page, and hold their place until they have the script the sync names.
- The script source is a custom field reference, renamed or reset with the field like any other usage.
- Shared playback never carries into another project.
- The teleprompter state holds no countdown and is published only when it changes; time moves it only when playback stops at an end or the reader reaches another event.

## Reports

- A report is one aggregate containing its event records, show timing, and rundown snapshot.
- Capture the rundown plan when the report starts; later rundown edits must not change it.
- Store day offsets with report timestamps. Use absolute timeline positions for ordering and duration, and wall-clock values only for display.

## Imports and migrations

- Treat project files, spreadsheets, custom fields, migrated data as untrusted.
- Preserve fields the import/migration does not own.
- Validate/parse into the current model before runtime logic.
- Avoid source mutation; test round trips and non-mutation when preservation matters.
