# Roll mode

Roll is fully automatic playback, it takes precedence over event end actions.

It has two uses:

- **Start a rundown**: roll prepares the start of the rundown and runs it unattended
- **Loop a rundown**: roll runs the rundown day after day, eg: a show which repeats daily

Roll can also take over from manual playback to automate the rest of a rundown.

Each rule starts with its name in bold, and lists the tests which cover it. Code and reviews refer to a rule by its name, eg: roll spec "Running ahead never starts an event early".
Change this spec with any change to roll behaviour.

## Behaviour

### Times

**Roll follows the time of day.** Rundown times are the time of day, in milliseconds from midnight, in the server's timezone. A rundown has no date: roll plays it on whichever day it is.

**Roll counts its own days.** An event is on roll's next day if it starts earlier in the day than the event before it, or if the event before it crosses midnight. This is not the rundown's day offset, which the editor shows: roll treats events which start at the same time as overlapping, where the day offset puts the second on the next day; and a zero-duration event which starts earlier moves the events after it to the next day in the day offset, while roll ignores it.

- `roll.utils.test.ts` > `loadRoll() only considers the first day`
- `roll.utils.test.ts` > `loadRoll() test that roll behaviour with overlapping times`

### Starting roll

**Roll needs a playable event.** Roll does not roll into skipped events or events of zero duration.

- `roll.utils.test.ts` > `should ignore events with 0 duration`
- `roll.utils.test.ts` > `loadRoll() should not roll skipped events`
- `roll.utils.test.ts` > `findNextRollEvent()`
- `runtimeState.roll.test.ts` > `a leading zero-duration placeholder is skipped when preparing the next show`
- `runtimeState.roll.test.ts` > `an opening cue marked as skipped stays unloaded when preparing the next show`
- `runtimeState.roll.test.ts` > `after the first day, roll waits for the first event when a skipped event comes before it`
- `runtimeState.roll.test.ts` > `after the first day, roll waits for the first event with a duration`

**Roll starts in the first day.** From a stop, roll looks only at the events of the rundown's first day: those before the first event which "Roll counts its own days" puts on a later day.

- An event of the first day which is on now runs from where it would be on schedule, with no runtime delay.
- Otherwise roll waits for the next event of the first day.
- Once the first day is over, or before it has started, roll waits for the first event of the rundown.

- `runtimeState.roll.test.ts` > `starting roll $case waits for the start of the rundown`
- `runtimeState.roll.test.ts` > `starting roll during the first day joins the event which is on now`
- `runtimeState.roll.test.ts` > `joining mid-event shows the scheduled time remaining without adding a runtime delay`
- `runtimeState.roll.test.ts` > `joining at an overnight cue's end waits for its next scheduled start`
- `roll.utils.test.ts` > `loadRoll() only considers the first day`
- `roll.utils.test.ts` > `loadRoll() with a clock on another day`
- `roll.utils.test.ts` > `loadRoll()` and the other `loadRoll()` suites

**Play, then roll, to start from a later event.** Roll takes over the playing event as it is, with its timing and offset, and without sending load or start again.

- `runtimeState.roll.test.ts` > `roll takes over a playing event without loading it again`
- `runtime.service.roll.test.ts` > `taking over manual playback preserves its timing without repeating load or start automations`

**Roll uses the loaded event.** With an event loaded but not playing, roll runs it if it is on now and otherwise waits for its scheduled start.

- `runtimeState.roll.test.ts` > `a midnight cue becomes due when the clock reaches its scheduled start`

**Roll is refused while rolling or in overtime.** Overtime also blocks "Play, then roll, to start from a later event". This rule has no test.

### While rolling

**A rolling event plays as in Play mode.** Timer phases and their notifications are the same. Added time moves the finish.

- `runtime.service.roll.test.ts` > `roll timer phases`

**Roll ignores end actions.** When an event finishes, roll loads the next playable event in rundown order. If the next event is due, roll starts it; otherwise roll waits for its scheduled start.

- `runtime.service.roll.test.ts` > `roll ignores end actions and waits through a gap before starting the next event`

**Roll loops the rundown.** After the last event, roll waits for the first event's next scheduled start. In a rundown with one event, that event follows itself.

- `runtimeState.roll.test.ts` > `a rolling rundown loops, day after day`
- `roll.utils.test.ts` > `findNextRollEvent()`

**A waiting event starts on time, also across midnight.** An event at 00:00 starts as the day turns, however late after midnight the next timer update lands.

- `runtimeState.roll.test.ts` > `a late update just after midnight still marks the midnight cue as due`
- `runtimeState.roll.test.ts` > `rolling into an event after midnight adds no runtime delay and rolls on into the next`

### Runtime offset

**Roll carries the offset.** The runtime offset carries into the wait for the next event. Starting an event backdates it to its scheduled start, which works the offset out again.

- `runtime.service.roll.test.ts` > `a clock moved past the end counts the skipped time as delay: the running event waits`

**A delay moves the wait.** A delayed event starts its delay later than scheduled, also when the delay carries it past midnight.

- `runtimeState.roll.test.ts` > `a five-minute delay stays in the pre-roll countdown as time passes`
- `runtimeState.roll.test.ts` > `a delay which carries a cue past midnight keeps its countdown as the day turns`

**Running ahead never starts an event early.** While roll waits, an event starts no earlier than its scheduled time.

- `runtimeState.roll.test.ts` > `running ahead still starts the next cue at its scheduled time`
- `runtimeState.roll.test.ts` > `running ahead still starts a cue after midnight at its scheduled time`

**Delay entries are not applied.** Roll plays the original schedule.

- `runtimeState.roll.test.ts` > `an unapplied delay entry currently leaves playback on the original schedule`

### Recovery

**A clock jump past the end is a finish.** A clock jump which finishes the running event moves roll on as in "Roll ignores end actions", and the skipped time counts as delay. A clock moved back before the running event's start reads as midnight passing: the event finishes. While roll waits, only a step back of more than 12 hours does.

- `runtime.service.roll.test.ts` > `roll after the clock jumps`

**Recovery starts over in the first day.** When the clock skips out of the running event without finishing it, and when roll is restored after a restart, roll finds its place as in "Roll starts in the first day". Recovery loses the runtime offset. The time-skip path has no test, and may not be reachable: a jump out of the running event finishes it first.

- `runtime.service.roll.test.ts` > `resuming a rolling show finds its place by the clock`

**Roll from a pause starts over in the first day**, as in "Roll starts in the first day".

- `runtimeState.roll.test.ts` > `roll from a pause finds its place by the clock`

### Notifications

**Notifications follow the lifecycle invariants.** See [lifecycle events](../../docs/agent-guides/domain-invariants.md#lifecycle-events). Each event is loaded, started and finished once, in order, after the runtime has committed its state. While roll waits for an event, it sends load at once and start only when the event starts.

- `runtime.service.roll.test.ts` > `roll lifecycle`

## Known gaps

These are kept executable as `test.fails`, so each one fails loudly once fixed. When you fix one, turn it into a plain test and move it to the rule it now satisfies.

- Joining a count-to-end event after midnight does not count down to its end today: `runtimeState.roll.test.ts` > `joining a count-to-end event after midnight counts down to its end today`
- Starting a delayed event loses its shifted finish time: `runtimeState.roll.test.ts` > `starting a delayed cue preserves its shifted finish time`
- Finish automations are not always sent for, or with, the event which finished: `runtime.service.roll.test.ts` > `roll automation bugs`
- Finishing the last event sends a new start before waiting for tomorrow: `runtime.service.roll.test.ts` > `finishing the last cue waits for tomorrow without emitting a new start automation`
- Waking from a long server pause, roll checks only the event it was waiting for, not a later event which is now on, even within the first day: `runtimeState.roll.test.ts` > `waking from a long pause, roll joins the event which is on now`
- "Running ahead never starts an event early" holds only for the wait itself, which clamps the offset at zero. Rolling on into the next event, and a hot reload while waiting, use the raw offset. Starting from a stop and recovery are not affected, since they clear the offset.
  - `runtimeState.roll.test.ts` > `running ahead by more than the gap still waits for the next cue`
  - `runtimeState.roll.test.ts` > `a hot reload while running ahead keeps waiting for the cue`
- A hot reload after midnight, while a delayed event waits, moves its start a day later: `runtimeState.roll.test.ts` > `a hot reload after midnight keeps the countdown of a delayed cue`
- At the exact end of a loaded event, "Roll uses the loaded event" starts it with no time left, while roll from a stop waits for its next start. This has no test.
- With a delay after midnight, roll on a loaded event, roll waiting for the start of the rundown, and a hot reload can wait more than a day: they still read the clock minus the delay as the day before. Only the hot reload has a test, above.
- An event lasting exactly 24 hours does not count as crossing midnight in "Roll counts its own days". This has no test.

## Target behaviour

This is the behaviour roll is built towards, in the v5 rewrite. A rule marked **Today** already holds on master and is specified under Behaviour. A rule marked **Change** is not built yet, and says what master does instead. When a change lands, move the rule into Behaviour with its tests, and remove what it replaces.

### Starting roll

- **Roll starts in the first day.** Today.
- **Roll uses the loaded event.** Today.
- **Play, then roll, to start from a later event.** Today.
- **Roll from a pause resumes the paused event.** Change. The paused event continues with its timing, the pause counts as delay, and roll moves on from its end. Today, "Roll from a pause starts over in the first day".

### Moving between events

- **An event starts at the later of its plan and the previous end.** Change. Its plan is its scheduled start plus delay. It never starts early, and gaps absorb lateness. Today, roll waits for the scheduled start plus the carried offset, gaps do not absorb lateness, and running ahead can start an event early (see the running-ahead known gap).
- **A late event plays its full duration.** Change. It finishes late, and the lateness carries until a gap absorbs it. A count-to-end event keeps its scheduled end, so a late start plays it shorter. The time strategy does not change playback. Today, every late start is backdated to the scheduled start: the event plays shorter and the offset drops to zero.
- **Added time extends only the running event.** Change. The next event then starts by "An event starts at the later of its plan and the previous end". Today, added time carries as offset into the next wait.
- **Delay entries are applied.** Change. Today, "Delay entries are not applied".

### Days and the end of the rundown

- **Roll uses the rundown's days.** Change. Roll takes each event's day from the rundown's day offset, as the editor shows it, instead of counting its own. Before this lands, the two differences in "Roll counts its own days" need a decision: whether events which start together are on the same day, and whether a zero-duration event without times moves the events after it to the next day.
- **Roll loops the rundown.** Today, also for a rundown of several days.
- **Lateness resets at a new run or day.** Change. Lateness resets when roll loops, or moves to the rundown's next day, but not when midnight passes during a show. Today, the offset carries into each wait, including across a loop.
- **Zero-duration events play as cues.** Change. A zero-duration event starts by "An event starts at the later of its plan and the previous end" and finishes on the next tick, through the same transitions as any event, so its load, start and finish fire in order. Events whose time passed before roll joined by the clock do not fire. Today, roll passes over them.
- **A count-to-end event with no time left plays with no time.** Change. When lateness passes its end, it starts and finishes on the next tick, so its notifications fire. Today, this is not specified and has no test.

### Recovery and edits

- **A restart resumes from the saved position.** Change. The running event continues with its actual start, added time and offset, or, if it ended while the server was down, roll moves on from it. Today, "Recovery starts over in the first day".
- **Missed events are skipped, never fired late.** Change. After the server sleeps or the clock jumps forward, events whose time passed are skipped and logged once, and the event due now starts. An event noticed one tick late still fires. Today, a jump past the end is a finish, and missed events still play, each shifted by the skipped time.
- **A backward clock step never replays an event.** Change. The running event plays out its duration, and the next event waits for its planned time on the new clock. Today, a step back within the running event replays part of it, and one before its start finishes it.
- **Edits re-plan roll from where it is.** Change. The running event keeps its actual start and plays its new duration, later events use their new times, and the wait is worked out again. Deleting the running event ends it without a finish notification. Today, a hot reload patches the loaded event, with the known gaps listed above.

### Kept as today

"Roll follows the time of day", "Roll counts its own days", "A rolling event plays as in Play mode", "Roll ignores end actions" and "Notifications follow the lifecycle invariants".

## Implementation

The runtime state owns roll: it decides what loads and starts. The runtime service runs the transitions and reports what happened.

| Entry point                                        | Used for                                                          |
| -------------------------------------------------- | ----------------------------------------------------------------- |
| `runtimeService.roll()` → `runtimeState.roll()`    | Starting roll, from a stop, a pause or a loaded event             |
| `runtimeService.resume()` → `runtimeState.roll()`  | Restoring roll after a restart                                    |
| `runtimeState.update(epoch)`                       | Timer ticks, waiting countdown (`timer.secondaryTimer`), midnight |
| `runtimeState.roll()` after the countdown finishes | Starting the loaded event                                         |
| `runtimeState.rollNext()` after an event finishes  | Loading the next event, keeping the offset                        |
| `loadRoll()`                                       | Where roll starts by the clock, in the first day                  |
| `findNextRollEvent()`                              | The next playable event, wrapping to the first                    |

Both helpers read `metadata.playableEventOrder`, which keeps roll aligned with rundown indexes.

While roll waits, `_timer.secondaryTarget` holds the start time of the loaded event in the time of day, plus a day when it is tomorrow. When the clock crosses midnight the target moves back by a day, so an event which fell due as the day turned stays due ("A waiting event starts on time, also across midnight").

When a rolling event finishes, the transition and notifications follow this sequence:

```mermaid
sequenceDiagram
    participant Timer
    participant Service as Runtime service
    participant State as Runtime state
    participant Events as Lifecycle events
    participant Clients
    participant Consumers as Reports and automations

    Timer->>State: update(epoch)
    State-->>Service: cue finished
    Service->>Events: onFinish(finished state)
    Service->>State: rollNext()
    State->>State: choose next cue, preserve offset
    State-->>Service: didLoad, didStart
    opt didLoad
        Service->>Events: onLoad(next state, unloaded state)
    end
    opt didStart
        Service->>Events: onStart(next state)
    end
    Service->>Clients: broadcast updated runtime
    Events-->>Consumers: deliver queued events in order
```
