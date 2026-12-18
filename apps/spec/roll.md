# Roll mode

Roll is fully automatic playback, it takes precedence over event end actions.

It has two uses:

- **Start a rundown**: roll prepares the start of the rundown and runs it unattended
- **Loop a rundown**: roll runs a rundown again once it is over, eg: a show which repeats daily, or a conference over several days

Roll can also take over from manual playback to automate the rest of a rundown.

Each rule starts with its name in bold, and lists the tests which cover it. Code and reviews refer to a rule by its name, eg: roll spec "Running ahead never starts an event early".
Change this spec with any change to roll behaviour.

## Behaviour

Roll is Play plus an automatic advance: when an event ends, roll starts the next one or waits for it. It follows the schedule as Play does, and adds only what Play cannot rebuild: the start it waits for.

### Times

**Roll follows the rundown's days.** An event is on the next day when it starts at or before the start of the event before it, or after one which crossed midnight (`calculateDayOffset()`), the same days the editor shows. So a cue at the same time as the one before is on the next day: a show which repeats its schedule each day is a rundown over several days, which plays one day after the other and loops, as "Roll loops the rundown" says. An event ends its duration after its start, so one of exactly a day ends at its start the next day. It has ended once playback would finish it: its duration has passed on the wall clock since its start, so an end in the hour the clock skips in spring passes as the clock skips it.

- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, an event at the same time as the one before is on the next day, as the editor shows it`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll joins an event of exactly a day, which ends at its start the next day`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll waits for the next event when the one before ended in the hour the clock skips, as playback ends it`

**Roll places events on the calendar from day zero.** Day zero is the local midnight which starts the rundown's first day of a run. Roll keeps no day zero of its own: while an event rolls, it is that of Play's start anchors, and while roll waits, that of the start it waits for, as a run which starts while roll waits has no start anchor yet. It is never read back from a time of day. Rundown times are local times of day on the wall clock, so the server's time zone is an input to roll: servers which sync must share it.

- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, measures lateness on the calendar, so an event across a DST change ends on its planned time`
- `runtimeState.test.ts` > `rolling into an event across a DST change keeps its planned times`
- `runtimeState.roll.test.ts` > `an event which ends as the clock springs forward carries no lateness into the next`

### Starting roll

**Roll needs a playable event.** Roll never rolls into skipped events or events of zero duration. With none to roll to, roll starts nothing and logs a warning.

- `roll.utils.test.ts` > `nextRollStep()` > `starting roll passes over events without a duration`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll never waits for a skipped event`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll starts nothing without an event with a duration`

**The loaded event picks the day, the clock picks the event.** Loading an event does not start roll from it. Roll plays the schedule by the clock: it joins the event on now where it would be on schedule, or waits for the next one. In a rundown over several days, the loaded event's rundown day is today, or the rundown's first day with nothing loaded, and roll starts from the first event of that day. A rundown which fits in a day is one run, any loaded event goes by the clock over all of it. Today is the day the clock is on, unless the rest of that rundown day is still on from yesterday, eg: the evening of a show after midnight. Once the rest of that rundown day is over today, roll waits for it tomorrow. In a rundown over several days only that rundown day's events count, so roll from Stop the evening before a conference waits for its first day, and with an event of its second day loaded, for its second day. Events before the place roll starts were never due in this run, so none is missed.

- `roll.utils.test.ts` > `nextRollStep()` > `starting roll waits for the first event`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll after the first day, waits for the second day`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll joins the event on now, missing none before it`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll joins yesterday's run after midnight`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll waits for an overnight event's next start when joining at its end`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll waits for the event still to come today`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll from a loaded event, joins the event on now rather than waiting for the loaded one`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll in a rundown over several days, joins the event on now in the loaded event's day`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll waits for tomorrow's run, once the rest of today's run is over`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll in a rundown over several days, waits for the loaded event's day tomorrow, once it passed today`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll in a rundown over several days, with nothing loaded, starts its first day, tomorrow once it passed today`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll in a rundown over several days, makes today the loaded event's day, also a later one`
- `roll.utils.test.ts` > `nextRollStep()` > `starting roll in a rundown over several days, joins its day's event past midnight, rather than the next day's`
- `runtimeState.roll.test.ts` > `joining mid-event shows the scheduled time remaining without adding a runtime delay`
- `runtimeState.roll.test.ts` > `joining a count-to-end event after midnight counts down to its end today`

**A roll from Stop or a loaded event starts on plan.** It starts a new run, with no lateness, whatever earlier playback did: it goes by the clock, never by the run of earlier playback.

- `runtimeState.roll.test.ts` > `a roll from a loaded event goes by the clock, not by the run of earlier playback`

**Play, then roll, to start from a later event.** Roll from Stop goes by the clock, so this is how to start roll from another event. Roll takes over the playing event as it is, with its timing and offset, and without sending load or start again. Roll from a pause resumes the paused event as Play would, also without sending start again: it keeps the time given by the pause as lateness for the rest of the rundown day, where Stop, then Roll, returns to the schedule.

- `runtimeState.roll.test.ts` > `roll from a pause resumes the paused event as play would, keeping its progress and offset`
- `runtime.service.roll.test.ts` > `taking over manual playback preserves its timing without repeating load or start automations`

**Roll is refused while rolling or in overtime.** So roll never takes over an event which has finished.

- `runtime.service.roll.test.ts` > `roll is refused while rolling or in overtime`

### While rolling

**A rolling event plays as in Play mode.** Roll starts an event as Play does, backdated to its planned start. Timer phases and their notifications are the same. Added time moves the finish.

- `runtime.service.roll.test.ts` > `roll timer phases`
- `runtimeState.test.ts` > `rolling into overnight event after midnight has correct offset and expected times`

**Roll ignores end actions.** When an event finishes, roll moves to the next playable event in rundown order which has not ended. If it is due, roll starts it on plan; otherwise roll waits for it. The events roll passes over which ended before roll reached them are logged as missed: the rest of the run it was in and those of the run it lands in, not those of the runs in between, eg: after a pause of days. Each is logged once, and never the event roll goes on with.

- `runtime.service.roll.test.ts` > `roll ignores end actions and waits through a gap before starting the next event`
- `roll.utils.test.ts` > `nextRollStep()` > `while rolling, misses the event it waited for when it ended meanwhile`
- `runtime.service.roll.test.ts` > `logs the events it passed after a clock jump, also past the end of a rundown over several days`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after the clock moved on by days, misses the rest of its run and the events of the run it lands in which ended before it`

**Roll loops the rundown.** It only moves forward, never into an earlier day of its run. After the last event, roll waits for the first event of the next run, which starts on the first day the first event's time comes after the last event's end: a rundown which fits in a day, from its first start to its last end, loops daily, a longer one, eg: a conference over three days, starts again the day after its last day. If the clock moved on by runs, roll joins the run on now. Whether it fits in a day is judged from the times, so a cue listed after the show which starts before it is played the next day, and the rundown still loops daily.

- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after the last event of a rundown over several days, waits for its first event in the next run`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after the last event of a rundown longer than a day, loops on the first day its first event comes after the end`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after the clock moved on by runs of a rundown over several days, joins the run on now`
- `roll.utils.test.ts` > `nextRollStep()` > `while rolling, once the clock passed the rest of a rundown over several days, waits for its next run`

- `roll.utils.test.ts` > `nextRollStep()` > `starting roll after the last event of the day, waits for the next day, not the day before`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after the last event of a rundown which fits in a day, waits for a new run the next day`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after the last event of a daily rundown, the clock moved on by days: joins the run on now`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, a cue listed after the show which starts before it is on the next day, and the rundown loops daily`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, loads the event which finished again in a rundown with one event`
- `runtimeState.roll.test.ts` > `a conference rolls each day's schedule, waiting overnight, on the rundown day it shows, and loops after its last day`
- `runtime.service.roll.test.ts` > `finishing the last cue waits for tomorrow without emitting a new start automation`
- `runtimeState.roll.test.ts` > `a new run starts its group again, rather than showing yesterday's group start`

**A waiting event starts on time, also across midnight.** An event at 00:00 starts as the day turns, however late after midnight the next timer update lands, as long as the event has not ended by then; one which has is missed, by "Roll ignores end actions". The rundown day counts on while roll waits in a run; while roll waits for a run to start, the rundown day counts from that run's day zero, as Play counts it from its start, so it is negative before the run's first day, eg: -1 the evening before, and expected starts stay on the calendar.

- `runtimeState.roll.test.ts` > `a late update just after midnight still marks the midnight cue as due`
- `runtimeState.roll.test.ts` > `rolling into an event after midnight adds no runtime delay and rolls on into the next`
- `runtimeState.test.ts` > `roll into overnight event after midnight sets currentDay correctly`
- `runtimeState.test.ts` > `a wait crossing midnight counts down, on the rundown day of the run it waits for`
- `runtimeState.test.ts` > `waiting between events crossing midnight increments currentDay`

**An edit to the event roll waits for moves the wait.** The wait follows the event's new time and rundown day, in the run day zero had before the edit. A wait which has passed ends on the next update, which starts the event as any wait does. An edit which moves the event to another rundown day drops the lateness roll carried. An edit which leaves the rolling or waited event without a duration makes roll move on to the event after it, late from its edited end, never back to an earlier one. Roll left with nothing to roll to, every event without a duration, stops playback and logs why once, from a wait or from the event it was playing. Deleting the event roll plays or waits for stops playback, as it does in Play.

- `runtimeState.roll.test.ts` > `an edit to the event roll waits for moves the wait to its new time and rundown day`
- `runtimeState.roll.test.ts` > `an edit which moves the event roll waits for to the next rundown day drops the lateness it carried`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after an edit left it without a duration, moves on to the event after it, late from its edited end`
- `roll.utils.test.ts` > `nextRollStep()` > `while rolling, after an edit left the event it waits for without a duration, moves on to the event after it`
- `runtime.service.roll.test.ts` > `roll whose wait ends with nothing left to roll to stops, logging it once`
- `runtime.service.roll.test.ts` > `roll playing an event an edit leaves with nothing to roll to stops`
- `runtime.service.roll.test.ts` > `deleting the event roll waits for stops playback, leaving no wait behind`

### Runtime offset

**Lateness carries through a rundown day.** Lateness is what happened in this run: an overrun, time added or a pause. It is the time since the finished event's planned end, placed on the calendar, so a DST change in the event is no lateness. Roll then goes by a clock that much behind for the events of that rundown day: the next event is the next one in order whose planned end plus the lateness is after now, and it starts once its planned start plus the lateness arrives. Events of a later rundown day or of the next run go by the clock, so lateness never brings back an event of the next day which has ended. While roll waits, the lateness is its offset. Lateness is dropped on the next rundown day. Starting an event backdates it to its planned start, which works the offset out again, so a short event whose time the lateness used up starts and finishes on the next update.

- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, carries lateness into the wait for the next event of the day`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, with lateness, starts a next event which has not ended on the late clock, rather than missing it`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, with lateness, a short event the lateness used up finishes at once, and the next one carries it`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, at the end of a rundown day, waits for the next day's first event, dropping lateness`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, with lateness, judges the next rundown day on the clock, missing its event which ended`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after an event past midnight, drops lateness for the next rundown day's event`
- `roll.utils.test.ts` > `nextRollStep()` > `while rolling, starts the event it waits for when due, keeping its lateness`
- `runtimeState.roll.test.ts` > `lateness carries into the wait for the next event of the day`
- `runtimeState.test.ts` > `a reset while waiting to roll keeps the offset roll follows`

**Running ahead never starts an event early.** While roll waits, an event starts no earlier than its scheduled time, also after a hot reload.

- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, running ahead never starts the next event early`
- `runtimeState.roll.test.ts` > `a hot reload while running ahead keeps waiting for the cue`

**Delay entries are not applied.** Roll plays the original schedule.

- `runtimeState.roll.test.ts` > `an unapplied delay entry currently leaves playback on the original schedule`

### Recovery

**When roll loses its place, it finds it again by the clock, in the run it was in.** A restart, or a clock moved back before the start of the rolling event, are the same to roll: it finds the event on now and starts it on plan, or waits for the next one, with no lateness, except the lateness of a wait roll was in, which the restore point keeps as when roll starts the event (`rollStartsAt`). The run goes on, so the rundown day counts on: the restore point saves the run as its start anchors, or, for a run roll waits to start, `rollStartsAt`, and back in the group it was in, the group keeps its start. Roll picks up the event it was on as it was: it does not send its load or start again, see "Notifications follow the lifecycle invariants". The events of the run which ended while roll had lost its place are logged as missed, never played, except the one it was playing, and none if that event is gone, as what was played is unknown. An event roll waited for never played, so it is missed too once it ended.

- `roll.utils.test.ts` > `nextRollStep()` > `finding its place again, after the clock moved back before the rolling event, waits for it again, measured from the plan`
- `roll.utils.test.ts` > `nextRollStep()` > `finding its place again, picks up the event it was on, which is on now, without playing it again`
- `roll.utils.test.ts` > `nextRollStep()` > `finding its place again, picks up the event it waited for, which is due now, sending only its start`
- `roll.utils.test.ts` > `nextRollStep()` > `finding its place again, plays the event on now again in the next run of a daily rundown`
- `roll.utils.test.ts` > `nextRollStep()` > `finding its place again, does not miss the event it was on, it was played`
- `roll.utils.test.ts` > `nextRollStep()` > `finding its place again, misses none when the event it was on is gone, as what was played is unknown`
- `roll.utils.test.ts` > `nextRollStep()` > `finding its place again, misses the event it waited for, it never played`
- `roll.utils.test.ts` > `nextRollStep()` > `finding its place again, after a restart overnight, keeps the run it was in, waiting for its next rundown day`
- `runtime.service.roll.test.ts` > `roll after a restart`
- `runtime.service.roll.test.ts` > `roll keeps the start of the group it was in`
- `runtime.service.roll.test.ts` > `roll waiting with lateness keeps waiting as long, from the restore point it saved`
- `runtime.service.roll.test.ts` > `roll restarted after the last day of a rundown over several days loops to its first event`
- `runtime.service.roll.test.ts` > `logs the events it missed while the server was down`

**A clock jump is no lateness.** A finish on an update long after the one before, eg: the system slept, counts lateness only to when the event ran out, the lateness it had before the jump, so an event loop stall over a real end keeps it; more than a day of lateness, eg: a pause of days, is dropped. Roll then moves on: the events it slept through are logged as missed, never played, and the event on now starts. A finish noticed on time is never a jump, however long ago the event's planned end was. A jump which stays in the rolling event leaves roll where it is; one back before the event's start is a lost place, by "When roll loses its place, it finds it again by the clock, in the run it was in".

- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after the clock jumped between updates: goes by the clock, missing the events it slept through`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after an event loop stall over its end, carries the lateness it had when it ran out`
- `roll.utils.test.ts` > `nextRollStep()` > `when an event finishes, after more than a day of lateness, eg: a pause of days, goes by the clock`
- `runtime.service.roll.test.ts` > `roll after the clock jumps`
- `runtime.service.roll.test.ts` > `a roll transition on a late tick measures from the tick`
- `runtimeState.roll.test.ts` > `a clock jump out of the rolling event`

### Notifications

**Notifications follow the lifecycle invariants.** See [lifecycle events](../../docs/agent-guides/domain-invariants.md#lifecycle-events). Each event is loaded, started and finished once, in order, after the runtime has committed its state. Roll sends load when it loads an event: another one, or the same one again after it finished in a rundown with one event. A restart or a time skip which finds the event roll was on, in its run, does not send its load again, nor its start while it is on now: they were sent, so its automations do not run twice. An event roll waited for gets its start once due. One the clock moved back before gets its start again once due, the one exception to starting once, see "A backward clock step never replays an event". Another event roll lands on gets its load and start. While roll waits for an event, it sends load at once and start only when the event starts. Roll which stops, eg: with nothing left to roll to, sends stop.

- `runtime.service.roll.test.ts` > `roll lifecycle`
- `runtime.service.roll.test.ts` > `roll picks up the event on now without running its load or start automations again`
- `runtime.service.roll.test.ts` > `roll waiting for an event which is due after the restart starts it, without loading it again`
- `runtime.service.roll.test.ts` > `a clock moved back is a time skip: roll waits for the event again, without loading it again`
- `runtime.service.roll.test.ts` > `roll automations`

## Known gaps

These are kept executable as `test.fails`, so each one fails loudly once fixed. When you fix one, turn it into a plain test and move it to the rule it now satisfies.

- Starting a delayed event loses its shifted finish time: `runtimeState.roll.test.ts` > `starting a delayed cue preserves its shifted finish time`
- An event which starts inside a DST gap, which the clock skips in spring, starts when the clock reads its time an hour later and runs its full duration, so it ends late and the next event may be missed: `runtimeState.roll.test.ts` > `an event starting inside a DST gap ends on its planned end`

## Target behaviour

This is the behaviour roll is built towards, in the v5 rewrite. Each rule is not built yet, and says what roll does instead today. When a change lands, move the rule into Behaviour with its tests, and remove what it replaces.

- **An event starts at the later of its plan and the previous end.** Its plan is its scheduled start plus delay. It never starts early, and gaps absorb lateness. Today, roll waits for the scheduled start plus the carried lateness, and gaps do not absorb lateness.
- **A late event plays its full duration.** It finishes late, and the lateness carries until a gap absorbs it. A count-to-end event keeps its scheduled end, so a late start plays it shorter. The time strategy does not change playback. Today, every late start is backdated to the scheduled start: the event plays shorter and the offset drops to zero. So carried lateness stretches the wait for an event, but its start is backdated to plan and it plays shorter; this rule, with the delays work, resolves that half-rule by playing a late event its full duration.
- **Added time extends only the running event.** The next event then starts by "An event starts at the later of its plan and the previous end". Today, added time carries as offset into the next wait.
- **Delay entries are applied.** Today, "Delay entries are not applied".
- **Zero-duration events play as cues.** A zero-duration event starts by "An event starts at the later of its plan and the previous end" and finishes on the next tick, through the same transitions as any event, so its load, start and finish fire in order. Events whose time passed before roll joined by the clock do not fire. Today, roll passes over them.
- **A count-to-end event with no time left plays with no time.** When lateness passes its end, it starts and finishes on the next tick, so its notifications fire. Today, this is not specified and has no test.
- **A backward clock step never replays an event.** The running event plays out its duration, and the next event waits for its planned time on the new clock. Today, a step back within the running event replays part of it, and one before its start makes roll wait for it and send its start again once due.
- **Edits re-plan roll from where it is.** The running event keeps its actual start and plays its new duration, later events use their new times, and the wait is worked out again. Deleting the running event ends it without a finish notification. Today, a hot reload patches the loaded event.

## Implementation

`nextRollStep()` in `roll.utils.ts` decides every roll transition from the schedule: read it top to bottom to follow a roll. It takes what roll acts from (`RollInput`: the loaded event's id and whether roll is stopped, with no run yet, or in a run, given by its day zero: finding its place again, with whether it was playing the loaded event and the lateness of the wait it was in, waiting with its lateness, or moving on from a finished event, with when it ended for roll: now, or when it ran out after a clock jump) and returns one `RollStep`: start an event backdated to its planned start, wait for it, or over when there is no event to play. A start or a wait lists the events missed, and says whether it loads the event, by one rule: unless it is the loaded event and its timer never ran. It also says what roll already sent for the event when it picks it up after losing its place (`resumed`), so the service sends load and start only for what was not sent. Its rules have table tests in `roll.utils.test.ts`; the store and service tests only prove the wiring.

`runtimeState.roll()` takes over Play and Pause itself, as they need no schedule. Otherwise `roll()`, `rollNext()` and `resumeRoll()` describe the state for `nextRollStep()`, and `applyRollStep()` applies the step as Play would: it loads the event if the step says so, clears the start anchors and the group start when the event is in another run than the one roll was in (a roll from Stop has none), then starts the event with Play's `start()`, backdated, or counts down the wait with the lateness as the offset. `resumeRoll()` puts back the run the restore point saved, its start anchors, and finds roll's place as after a time skip. The runtime service logs and sends notifications for what happened.

| Entry point                                             | Used for                                                       |
| ------------------------------------------------------- | -------------------------------------------------------------- |
| `runtimeService.roll()` → `runtimeState.roll()`         | Starting roll, from a stop, a pause, a loaded or playing event |
| `runtimeService.resume()` → `runtimeState.resumeRoll()` | Finding roll's place again after a restart, in its run         |
| `runtimeState.update(at)`                               | Timer ticks, waiting countdown (`timer.secondaryTimer`)        |
| `runtimeState.roll()` after the countdown finishes      | Starting the event roll waits for                              |
| `runtimeState.rollNext()` after an event finishes       | Moving on from the event which finished                        |
| `findNextRollEvent()`                                   | A manual load next during roll, wrapping to the first event    |

`_timer.rollStartsAt`, when roll starts the event it waits for, its planned start plus the lateness, is all roll adds to the state. The restore point saves it beside the start anchors, so a restart rebuilds the lateness from it, and the day zero of a run roll waits to start, which has no start anchors and so no lateness.

On every tick:

- while roll waits, `update()` counts down to `rollStartsAt`, set by `rollStart()`, which `nextRollStep()` uses to start an event or wait for it, so the countdown ends when a step would start the event; the service then calls `roll()`
- `update()` returns whether the clock jumped out of the rolling event, a gap since the update before longer than the skip limit: forward past its end, which finishes it, or back before its start
- when the rolling event finishes, the service passes it to `rollNext()`
- otherwise, a clock jump back before the event's start makes roll find its place again, as after a restart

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
    State->>State: nextRollStep() decides, applyRollStep() applies
    State-->>Service: the step
    opt the step loads the event
        Service->>Events: onLoad(next state, unloaded state)
    end
    opt started
        Service->>Events: onStart(next state)
    end
    Service->>Clients: broadcast updated runtime
    Events-->>Consumers: deliver queued events in order
```
