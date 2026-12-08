# runtimeState time-core migration

**Status:** In progress

## Goal

Make temporal meaning explicit across `runtimeState` and timer calculations. Prevent mixing:

- `Instant`: epoch timestamp;
- `TimeOfDay`: local milliseconds since midnight, range `[0, dayInMs)`;
- `Duration`: elapsed or remaining milliseconds;
- `Day`: calendar-day offset.

Use `apps/server/src/lib/time-core/timeCore.ts` for conversions and temporal arithmetic. Branded types remain numbers at serialization boundaries.

## Current state

Completed foundation:

- temporal brands in `ontime-types`;
- `timeCore` helpers for now, conversion, duration arithmetic, midnight crossing, calendar-day distance;
- partial `runtimeState` adoption of `Instant`, `TimeOfDay`, `Day`, and `timeCore`;
- the timer base (T15): `runtimeState` keeps the timer's starts and pauses as instants and the restore point saves them, see below.

Remaining ambiguity:

- `TimerState`, `RundownState`, and `Offset` expose temporal fields as `number`/`MaybeNumber`;
- `timerUtils` timer calculations take typed inputs, and `runtimeState` brands their fields when building them; `findDayOffset` still takes raw numbers;
- `runtimeState` retains raw duration fields, manual arithmetic, and `as TimeOfDay`/`as Duration` casts.
- `getExpectedFinish` returns `MaybeNumber`: the count-to-end finish is not wrapped to a time of day.

Before the pure timer calculations can move to `ontime-utils` for client use:

- they take durations measured between instants by `runtimeState` (`sinceStart`, `pausedTime`), clients would measure them the same way;
- `getRuntimeOffset` asserts its inputs in `DEV` blocks, which only the server build strips;
- clients do not receive the timer base instants, `pausedDuration`, `_startDayOffset`, `hasFinished`, `triggerAhead` or the expected-time lookahead.

Candidate brand, to decide during the inventory slice:

- `TimelinePosition`: milliseconds from midnight of the rundown's first day, `timeStart + dayOffset * dayInMs`. None of the four brands fits it: it can pass `dayInMs`, so it is not a `TimeOfDay`, it has no calendar date, so it is not an `Instant`, and it is a position, not a `Duration`. It is rebuilt by hand in `report.utils.ts` (`getPlannedShowDuration`), `getTimeFrom.ts`, and `getRuntimeOffset` for the event. A brand would come with one `timeCore` helper that builds it from a `TimeOfDay` and a `Day`. Until then, store the parts separately, as events do (`timeStart`, `dayOffset`).

## Migration rules

- Classify each temporal field before changing it. No generic `Time` type.
- Convert only through `timeCore` or an explicit transport adapter.
- Keep public/websocket JSON numeric where required; brand at the boundary.
- Keep type migration separate from behaviour changes.
- Preserve current midnight, rollover, pause, add-time, roll, and offset behaviour per slice.
- Add helpers only when they encode a named temporal rule and remove caller casts/arithmetic.

## Slices

- [x] Add temporal brands and initial `timeCore` helpers/tests.
- [ ] Inventory temporal fields in `TimerState`, `RundownState`, `Offset`, and private runtime state; assign intended types.
- [ ] Migrate pure `timerUtils` functions by temporal concept; add focused midnight/rollover tests.
- [ ] Migrate private `RuntimeState` fields and calculations; remove local casts/manual conversions.
- [ ] Migrate shared runtime contracts and add numeric transport adapters where compatibility requires them.
- [ ] Update remaining callers, fixtures, and mocks.
- [ ] Remove superseded helpers, casts, and ambiguous temporal numbers.

Each slice must leave old/new boundaries explicit, compile cleanly, and preserve behaviour.

### Timer base (T15)

The server keeps sending derived timer values: automations, end actions, roll, `/api/poll`, MCP and Companion read them, and automation templates accept any store path. So the derived values stay, but each one follows from the clock plus a small base state. The rundown is needed only once per load or edit.

Done:

- `runtimeState` keeps `_now` beside `clock`, and the base as instants: `_timer.startedAt`, `_timer.pausedAt`, `_startEpoch`, `_groupStartedAt`. The store's `timer.startedAt`, `rundown.actualStart` and `rundown.actualGroupStart` are their times of day, set only through the paired setters.
- Timer calculations take durations measured between instants on the local wall clock (`sinceStart`, `pausedTime`, `timeCore.wallTimeSince`) instead of guessing midnight crossings from times of day. A pause longer than a day keeps all its time, and a DST change keeps the planned times.
- The restore point saves the base: instants, `startDayOffset`, the offset reset baseline and `groupStartedAt`; `firstStart` and `currentDay` follow from `startEpoch`. Resume rebuilds nothing; a point without the base is rejected as invalid.
- Roll places events on the calendar from day zero (`timeCore.instantOnDay`): the run roll is in comes from the start anchors, as Play's does, or while roll waits for a run to start from `_timer.rollStartsAt`, when roll starts the event it waits for, which the restore point saves.

Still derived from times of day:

- `getRuntimeOffset` and `getExpectedFinish` take the event's start as a time of day, with the start day.

## Required coverage

- before, at, and after midnight;
- overnight and multi-day rundowns;
- local-day calculation across timezone/DST offset changes;
- pause/resume, added time, elapsed/remaining duration;
- roll waits and expected finish;
- offset resets and day offsets.

## Complete when

- Runtime/timer boundaries use semantic temporal types or documented numeric transport fields.
- Temporal conversions/arithmetic use `timeCore` or named pure helpers.
- No unexplained temporal casts or ambiguous numeric fields remain in migrated scope.
- Focused tests cover the required boundaries.

After completion, remove this migration tracker. Keep durable rules in `docs/agent-guides/domain-invariants.md`.
