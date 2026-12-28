import { Instant, Maybe, OntimeEvent, PlayableEvent } from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE, createEvent, dayInMs } from 'ontime-utils';

import { makeOntimeDelay, makeOntimeEvent, makeRundown } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { processRundown } from '../../../api-data/rundown/rundown.dao.js';
import { type RollInput, type RollStep, eventStart, findNextRollEvent, nextRollStep } from '../roll.utils.js';

const hour = MILLIS_PER_HOUR;
const minute = MILLIS_PER_MINUTE;
/** day zero of the rundowns here, local midnight */
const jan1 = new Date(2026, 0, 1).getTime() as Instant;
const on = (day: number, clock: number) => new Date(2026, 0, 1 + day, 0, 0, 0, clock).getTime() as Instant;

/** events as [id, start, end], the rundown derives their days */
type Events = [string, number, number, Partial<OntimeEvent>?][];
function prepare(events: Events) {
  const input = makeRundown({
    entries: Object.fromEntries(
      events.map(([id, timeStart, timeEnd, patch]) => [
        id,
        createEvent({ id, timeStart, timeEnd, ...patch }) as PlayableEvent,
      ]),
    ),
    order: events.map(([id]) => id),
  });
  const metadata = processRundown(input, []);
  return { rundown: { ...input, entries: metadata.entries }, metadata };
}

const twoEvents: Events = [
  ['A', 9 * hour, 10 * hour],
  ['B', 10 * hour, 11 * hour],
];
const withZeroLength = (at: number): Events => [twoEvents[0], ['zero', at, at], twoEvents[1]];
const threeEvents: Events = [...twoEvents, ['C', 11 * hour, 12 * hour]];
// C was edited to no duration while roll was on it
const editedToZero: Events = [...twoEvents, ['C', 11 * hour, 11 * hour], ['D', 12 * hour, 13 * hour]];
// B starts earlier than A, so it is on the second day
const twoDays: Events = [
  ['A', 9 * hour, 10 * hour],
  ['B', 8 * hour, 12 * hour],
];
// the same schedule each day, so each day is a rundown day of its own
const conference: Events = [0, 1, 2].flatMap((day): Events => [
  [`day ${day} am`, 9 * hour, 12 * hour],
  [`day ${day} pm`, 13 * hour, 17 * hour],
]);
// a show past midnight on each day, the breakfast after it is on the next day
const nightShows: Events = [
  ['show 1', 20 * hour, 2 * hour],
  ['breakfast', 9 * hour, 10 * hour],
  ['show 2', 20 * hour, 2 * hour],
];
// a day show, then an evening show which starts at midnight
const dailyShow: Events = [
  ['day 1', 14 * hour, 15 * hour],
  ['day 2', 15 * hour, 17 * hour],
  ['evening 1', 0, 2 * hour],
  ['evening 2', 2 * hour, 4 * hour],
];

type Row = {
  case: string;
  events: Events;
  from: {
    eventId?: string;
    playback?: RollInput['playback'];
    dayZero?: Maybe<Instant>;
    endedAt?: Instant;
    wasPlaying?: boolean;
  };
  at: Instant;
  step: ReturnType<typeof step> | RollStep;
};

function decide({ events, from, at }: Row) {
  const { eventId = null, playback = 'stopped', dayZero = null, endedAt = at, wasPlaying = true } = from;
  const { rundown, metadata } = prepare(events);
  const step = nextRollStep(rollInput(), rundown, metadata, at);
  if (step.type !== 'start' && step.type !== 'wait') return step;
  // rows place the event on the calendar, which reads more easily than the day zero of its run
  const { dayZero: placedIn, ...rest } = step;
  return { ...rest, plannedStart: eventStart(rundown.entries[step.eventId] as PlayableEvent, placedIn) };

  function rollInput(): RollInput {
    if (playback === 'stopped') return { eventId, playback };
    const base = { eventId, dayZero: dayZero as Instant };
    if (playback === 'finished') return { ...base, playback, endedAt };
    if (playback === 'waiting') return { ...base, playback };
    return { ...base, playback, wasPlaying };
  }
}

/** a step which loads its event and starts it on plan, placed by its planned start, a row overrides what differs */
function step(type: 'start' | 'wait', eventId: string, plannedStart: Instant, patch: object = {}) {
  return { type, eventId, plannedStart, startsAt: plannedStart, loads: true, resumed: null, missed: [], ...patch };
}

describe('nextRollStep()', () => {
  test.each<Row>([
    {
      case: 'waits for the first event',
      events: dailyShow,
      from: {},
      at: on(0, 13 * hour),
      step: step('wait', 'day 1', on(0, 14 * hour)),
    },
    {
      case: 'after the first day, waits for the second day',
      events: dailyShow,
      from: {},
      at: on(0, 18 * hour),
      step: step('wait', 'evening 1', on(1, 0)),
    },
    {
      case: 'joins the event on now, missing none before it',
      events: dailyShow,
      from: {},
      at: on(0, 15 * hour + 30 * minute),
      step: step('start', 'day 2', on(0, 15 * hour)),
    },
    {
      case: "joins yesterday's run after midnight",
      events: dailyShow,
      from: {},
      at: on(1, hour),
      step: step('start', 'evening 1', on(1, 0)),
    },
    {
      case: "waits for an overnight event's next start when joining at its end",
      events: [['overnight', 23 * hour, hour]],
      from: {},
      at: on(1, hour),
      step: step('wait', 'overnight', on(1, 23 * hour)),
    },
    {
      case: 'never waits for a skipped event',
      events: [
        ['skipped', 0, hour, { skip: true }],
        ['next', hour, 2 * hour],
      ],
      from: {},
      at: on(0, 3 * hour),
      step: step('wait', 'next', on(1, hour)),
    },
    {
      case: 'joins the event on now, not the one without a duration before it',
      events: [['P', 9 * hour, 9 * hour], ...twoEvents],
      from: {},
      at: on(0, 9 * hour + 30 * minute),
      step: step('start', 'A', on(0, 9 * hour)),
    },
    {
      case: 'after the last event of the day, waits for the next day, not the day before',
      events: [
        ['evening', 20 * hour, 21 * hour],
        ['morning', 10 * hour, 11 * hour],
      ],
      from: {},
      at: on(0, 21 * hour),
      step: step('wait', 'morning', on(1, 10 * hour)),
    },
    {
      case: 'waits for the event still to come today',
      events: [
        ['late show', 21 * hour, 22 * hour],
        ['morning', 9 * hour, 10 * hour],
        ['evening', 20 * hour, 20 * hour + 30 * minute],
      ],
      from: { eventId: 'evening' },
      at: on(0, 15 * hour),
      step: step('wait', 'evening', on(0, 20 * hour), { loads: false }),
    },
    {
      case: "waits for tomorrow's run, once the rest of today's run is over",
      events: twoEvents,
      from: { eventId: 'A' },
      at: on(0, 12 * hour),
      step: step('wait', 'A', on(1, 9 * hour), { loads: false }),
    },
    {
      case: 'from a loaded event, joins the event on now rather than waiting for the loaded one',
      events: threeEvents,
      from: { eventId: 'C' },
      at: on(0, 9 * hour + 30 * minute),
      step: step('start', 'A', on(0, 9 * hour)),
    },
    {
      case: "in a rundown over several days, joins the event on now in the loaded event's day",
      events: [...twoEvents, ['C', 8 * hour, 12 * hour]],
      from: { eventId: 'B' },
      at: on(0, 9 * hour + 30 * minute),
      step: step('start', 'A', on(0, 9 * hour)),
    },
    {
      case: 'joins an event of exactly a day, which ends at its start the next day',
      events: [['all day', 9 * hour, 9 * hour, { duration: dayInMs }]],
      from: {},
      at: on(1, 8 * hour),
      step: step('start', 'all day', on(0, 9 * hour)),
    },
    {
      case: "in a rundown over several days, waits for the loaded event's day tomorrow, once it passed today",
      events: conference,
      from: { eventId: 'day 1 am' },
      at: on(0, 18 * hour),
      step: step('wait', 'day 1 am', on(1, 9 * hour), { loads: false }),
    },
    {
      case: 'in a rundown over several days, with nothing loaded, starts its first day, tomorrow once it passed today',
      events: conference,
      from: {},
      at: on(0, 18 * hour),
      step: step('wait', 'day 0 am', on(1, 9 * hour)),
    },
    {
      case: "in a rundown over several days, makes today the loaded event's day, also a later one",
      events: conference,
      from: { eventId: 'day 2 pm' },
      at: on(0, 14 * hour),
      step: step('start', 'day 2 pm', on(0, 13 * hour), { loads: false }),
    },
    {
      case: "in a rundown over several days, joins its day's event past midnight, rather than the next day's",
      events: nightShows,
      from: {},
      at: on(1, hour),
      step: step('start', 'show 1', on(0, 20 * hour)),
    },
    {
      case: 'waits for the next event when the one before ended in the hour the clock skips, as playback ends it',
      // Europe/Copenhagen springs forward from 02:00 to 03:00 on 2026-03-29, day 87 of the year
      events: [
        ['A', hour + 30 * minute, 2 * hour + 30 * minute],
        ['B', 3 * hour + 15 * minute, 4 * hour],
      ],
      from: {},
      at: on(87, 3 * hour + 10 * minute),
      step: step('wait', 'B', on(87, 3 * hour + 15 * minute)),
    },
    {
      case: 'waits for the next event when a count to end one ended in the hour the clock skips, as playback ends it',
      events: [
        ['A', hour + 30 * minute, 2 * hour + 30 * minute, { countToEnd: true }],
        ['B', 3 * hour + 15 * minute, 4 * hour],
      ],
      from: {},
      at: on(87, 3 * hour + 10 * minute),
      step: step('wait', 'B', on(87, 3 * hour + 15 * minute)),
    },
    {
      case: 'waits for an event without a duration, also when no event has one',
      events: [['zero', 9 * hour, 9 * hour]],
      from: {},
      at: on(0, 8 * hour),
      step: step('wait', 'zero', on(0, 9 * hour)),
    },
    {
      case: 'starts nothing without an event to play',
      events: [['skipped', 9 * hour, 10 * hour, { skip: true }]],
      from: {},
      at: on(0, 9 * hour),
      step: { type: 'over', reason: 'no-events' },
    },
  ])('starting roll $case', (row) => {
    expect(decide(row)).toEqual(row.step);
  });

  const finished = (eventId: string, patch: Row['from'] = {}): Row['from'] => ({
    eventId,
    playback: 'finished',
    dayZero: jan1,
    ...patch,
  });

  test.each<Row>([
    {
      case: 'after a late end, starts the next event then, so it plays its full duration',
      events: twoEvents,
      from: finished('A'),
      at: on(0, 10 * hour + 5 * minute),
      step: step('start', 'B', on(0, 10 * hour), { startsAt: on(0, 10 * hour + 5 * minute) }),
    },
    {
      case: 'after a late end, waits for the next event on its plan, the gap before it absorbs the lateness',
      events: [
        ['A', 9 * hour, 10 * hour],
        ['B', 10 * hour + 30 * minute, 11 * hour],
      ],
      from: finished('A'),
      at: on(0, 10 * hour + 5 * minute),
      step: step('wait', 'B', on(0, 10 * hour + 30 * minute)),
    },
    {
      case: 'after a late end past the end of the next event, plays it in full rather than missing it',
      events: [
        ['A', 9 * hour, 10 * hour],
        ['B', 10 * hour, 10 * hour + 5 * minute],
        ['C', 10 * hour + 5 * minute, 11 * hour],
      ],
      from: finished('A'),
      at: on(0, 10 * hour + 10 * minute),
      step: step('start', 'B', on(0, 10 * hour), { startsAt: on(0, 10 * hour + 10 * minute) }),
    },
    {
      case: 'after a late end past the end of a count to end event, misses it and starts the one after from that end',
      events: [
        ['A', 9 * hour, 10 * hour],
        ['B', 10 * hour, 10 * hour + 5 * minute, { countToEnd: true }],
        ['C', 10 * hour + 5 * minute, 11 * hour],
      ],
      from: finished('A'),
      at: on(0, 10 * hour + 10 * minute),
      step: step('start', 'C', on(0, 10 * hour + 5 * minute), {
        startsAt: on(0, 10 * hour + 10 * minute),
        missed: ['B'],
      }),
    },
    {
      case: 'running ahead never starts the next event early',
      events: twoEvents,
      from: finished('A'),
      at: on(0, 9 * hour + 30 * minute),
      step: step('wait', 'B', on(0, 10 * hour)),
    },
    {
      case: "at the end of a rundown day, waits for the next day's first event, dropping lateness",
      events: conference,
      from: finished('day 0 pm'),
      at: on(0, 17 * hour + 20 * minute),
      step: step('wait', 'day 1 am', on(1, 9 * hour)),
    },
    {
      case: 'after a late end past midnight, starts the event of the next rundown day it passed then',
      events: [
        ['A', 23 * hour, 5 * minute],
        ['B', 10 * minute, 15 * minute],
        ['C', 15 * minute, 45 * minute],
      ],
      from: finished('A'),
      at: on(1, 20 * minute),
      step: step('start', 'B', on(1, 10 * minute), { startsAt: on(1, 20 * minute) }),
    },
    {
      case: "after an event past midnight, waits for the next rundown day's event on plan, the gap absorbs a late end",
      events: nightShows,
      from: finished('show 1'),
      at: on(1, 2 * hour + 10 * minute),
      step: step('wait', 'breakfast', on(1, 9 * hour)),
    },
    {
      case: 'after a late end, a short event plays its full duration from that end',
      events: [
        ['a', 9 * hour, 10 * hour],
        ['b', 10 * hour, 10 * hour + 5 * minute],
        ['c', 10 * hour + 5 * minute, 10 * hour + 8 * minute],
        ['d', 10 * hour + 8 * minute, 11 * hour],
      ],
      from: finished('b'),
      at: on(0, 10 * hour + 10 * minute),
      step: step('start', 'c', on(0, 10 * hour + 5 * minute), { startsAt: on(0, 10 * hour + 10 * minute) }),
    },
    {
      case: 'measures lateness on the calendar, so an event across a DST change ends on its planned time',
      // Europe/Copenhagen springs forward at 02:00 on 2026-03-29, day 87 of the year
      events: [
        ['dst', hour + 30 * minute, 4 * hour],
        ['next', 4 * hour, 5 * hour],
      ],
      from: finished('dst', { dayZero: on(87, 0) }),
      at: on(87, 4 * hour),
      step: step('start', 'next', on(87, 4 * hour)),
    },
    {
      case: 'after the clock jumped between updates: goes by the clock, missing the events it slept through',
      events: threeEvents,
      from: finished('A', { endedAt: on(0, 10 * hour) }),
      at: on(0, 11 * hour + 20 * minute),
      step: step('start', 'C', on(0, 11 * hour), { missed: ['B'] }),
    },
    {
      case: 'after an event loop stall over its end, starts the next event from when the one before ran out',
      events: twoEvents,
      from: finished('A', { endedAt: on(0, 10 * hour + 5 * minute) }),
      at: on(0, 10 * hour + 5 * minute + 1500),
      step: step('start', 'B', on(0, 10 * hour), { startsAt: on(0, 10 * hour + 5 * minute) }),
    },
    {
      case: 'after more than a day of lateness, eg: a pause of days, goes by the clock',
      events: threeEvents,
      from: finished('A'),
      at: on(1, 11 * hour + 30 * minute),
      step: step('start', 'C', on(1, 11 * hour), { missed: ['B', 'A'] }),
    },
    {
      case: 'after the last event of a rundown which fits in a day, waits for a new run the next day',
      events: twoEvents,
      from: finished('B'),
      at: on(0, 11 * hour + 5 * minute),
      step: step('wait', 'A', on(1, 9 * hour)),
    },
    {
      case: 'after the last event of a daily rundown, the clock moved on by days: joins the run on now',
      events: twoEvents,
      from: finished('B', { endedAt: on(0, 11 * hour) }),
      at: on(3, 10 * hour),
      step: step('start', 'B', on(3, 10 * hour), { missed: ['A'] }),
    },
    {
      case: 'after the clock moved on by days, misses the rest of its run and the events of the run it lands in which ended before it',
      events: threeEvents,
      from: finished('A', { endedAt: on(0, 10 * hour) }),
      at: on(3, 11 * hour + 30 * minute),
      step: step('start', 'C', on(3, 11 * hour), { missed: ['B', 'A'] }),
    },
    {
      case: 'after the last event of a rundown over several days, waits for its first event in the next run',
      events: twoDays,
      from: finished('B'),
      at: on(1, 12 * hour),
      step: step('wait', 'A', on(2, 9 * hour)),
    },
    {
      case: 'after the last event of a rundown longer than a day, loops on the first day its first event comes after the end',
      events: [
        ['opening', 20 * hour, 22 * hour],
        ['day 2', 10 * hour, 21 * hour],
      ],
      from: finished('day 2'),
      at: on(1, 21 * hour),
      step: step('wait', 'opening', on(2, 20 * hour)),
    },
    {
      case: 'after the clock moved on by runs of a rundown over several days, joins the run on now',
      events: conference,
      from: finished('day 0 am', { endedAt: on(0, 12 * hour) }),
      at: on(10, 10 * hour),
      step: step('start', 'day 1 am', on(10, 9 * hour), {
        missed: ['day 0 pm', 'day 1 pm', 'day 2 am', 'day 2 pm', 'day 0 am'],
      }),
    },
    {
      case: 'loads the event which finished again in a rundown with one event',
      events: [['only', 9 * hour, 10 * hour]],
      from: finished('only'),
      at: on(0, 10 * hour),
      step: step('wait', 'only', on(1, 9 * hour)),
    },
    {
      case: 'an event at the same time as the one before is on the next day, as the editor shows it',
      events: [
        ['doors', 20 * hour, 20 * hour + 5 * minute],
        ['show', 20 * hour, 22 * hour],
      ],
      from: finished('show'),
      at: on(1, 22 * hour),
      step: step('wait', 'doors', on(2, 20 * hour)),
    },
    {
      case: 'a cue listed after the show which starts before it is on the next day, and the rundown loops daily',
      events: [
        ['show', 20 * hour, 22 * hour],
        ['pre-show', 19 * hour + 30 * minute, 20 * hour],
      ],
      from: finished('pre-show'),
      at: on(1, 20 * hour),
      step: step('start', 'show', on(1, 20 * hour)),
    },
    {
      case: 'after an edit left it without a duration, moves on to the event after it, late from its edited end',
      events: editedToZero,
      from: finished('C'),
      at: on(0, 11 * hour + 10 * minute),
      step: step('wait', 'D', on(0, 12 * hour)),
    },
    {
      case: 'starts an event without a duration due at its end, a late tick after it',
      events: withZeroLength(10 * hour),
      from: finished('A', { endedAt: on(0, 10 * hour) }),
      at: on(0, 10 * hour + 32),
      step: step('start', 'zero', on(0, 10 * hour)),
    },
    {
      case: 'after a late end, starts the event without a duration it passed then',
      events: withZeroLength(10 * hour),
      from: finished('A'),
      at: on(0, 10 * hour + 5 * minute),
      step: step('start', 'zero', on(0, 10 * hour), { startsAt: on(0, 10 * hour + 5 * minute) }),
    },
    {
      case: 'after the clock jumped over an event without a duration, misses it',
      events: withZeroLength(10 * hour),
      from: finished('A', { endedAt: on(0, 10 * hour) }),
      at: on(0, 10 * hour + 5 * minute),
      step: step('start', 'B', on(0, 10 * hour), { missed: ['zero'] }),
    },
    {
      case: 'passes over an event without a duration planned before its end',
      events: withZeroLength(9 * hour + 30 * minute),
      from: finished('A'),
      at: on(0, 10 * hour),
      step: step('start', 'B', on(0, 10 * hour)),
    },
    {
      case: 'passes over an event without a duration planned after the next one starts, rather than hold that one for it',
      events: withZeroLength(10 * hour + 30 * minute),
      from: finished('A'),
      at: on(0, 10 * hour),
      step: step('start', 'B', on(0, 10 * hour)),
    },
    {
      case: 'starts an event without a duration a moment ahead, when its end was found ahead',
      events: withZeroLength(10 * hour),
      from: finished('A'),
      at: on(0, 10 * hour - 10),
      step: step('start', 'zero', on(0, 10 * hour), { startsAt: on(0, 10 * hour - 10) }),
    },
    {
      case: 'a placeholder out of order does not stop the ones after it which are in order',
      events: [twoEvents[0], ['placeholder', 23 * hour, 23 * hour], ['zero', 10 * hour, 10 * hour], twoEvents[1]],
      from: finished('A'),
      at: on(0, 10 * hour),
      step: step('start', 'zero', on(0, 10 * hour)),
    },
    {
      case: 'a placeholder at midnight before the first event does not take over the wait for the next run',
      events: [
        ['placeholder', 0, 0],
        ['show', 20 * hour, 2 * hour],
      ],
      from: finished('show'),
      at: on(1, 2 * hour),
      step: step('wait', 'show', on(1, 20 * hour)),
    },
    {
      case: 'an event without a duration hours before an overnight show does not make the run longer than a day',
      events: [
        ['zero', hour, hour],
        ['show', 20 * hour, 2 * hour],
      ],
      from: finished('show'),
      at: on(1, 2 * hour),
      step: step('start', 'zero', on(1, hour), { startsAt: on(1, 2 * hour) }),
    },
  ])('when an event finishes, $case', (row) => {
    expect(decide(row)).toEqual(row.step);
  });

  test.each<Row>([
    {
      case: 'starts the event it waits for when due, on its plan',
      events: twoEvents,
      from: { eventId: 'B', playback: 'waiting', dayZero: jan1 },
      at: on(0, 10 * hour),
      step: step('start', 'B', on(0, 10 * hour), { loads: false }),
    },
    {
      case: 'misses the event it waited for when it ended meanwhile',
      events: threeEvents,
      from: { eventId: 'A', playback: 'waiting', dayZero: jan1 },
      at: on(0, 11 * hour + 30 * minute),
      step: step('start', 'C', on(0, 11 * hour), { missed: ['A', 'B'] }),
    },
    {
      case: 'once the clock passed the rest of a rundown over several days, waits for its next run',
      events: twoDays,
      from: { eventId: 'B', playback: 'waiting', dayZero: jan1 },
      at: on(1, 13 * hour),
      step: step('wait', 'A', on(2, 9 * hour), { missed: ['B'] }),
    },
    {
      case: 'after an edit left the event it waits for without a duration, still starts it',
      events: editedToZero,
      from: { eventId: 'C', playback: 'waiting', dayZero: jan1 },
      at: on(0, 11 * hour),
      step: step('start', 'C', on(0, 11 * hour), { loads: false }),
    },
  ])('while rolling, $case', (row) => {
    expect(decide(row)).toEqual(row.step);
  });

  test.each<Row>([
    {
      case: 'after the clock moved back before the rolling event, waits for it again, measured from the plan',
      events: twoEvents,
      from: { eventId: 'A', playback: 'resync', dayZero: jan1 },
      at: on(0, 8 * hour),
      step: step('wait', 'A', on(0, 9 * hour), { resumed: 'loaded' }),
    },
    {
      case: 'picks up the event it was on, which is on now, without playing it again',
      events: twoEvents,
      from: { eventId: 'A', playback: 'resync', dayZero: jan1 },
      at: on(0, 9 * hour + 30 * minute),
      step: step('start', 'A', on(0, 9 * hour), { resumed: 'started' }),
    },
    {
      case: 'picks up the event it waited for, which is due now, sending only its start',
      events: twoEvents,
      from: { eventId: 'B', playback: 'resync', dayZero: jan1, wasPlaying: false },
      at: on(0, 10 * hour + 30 * minute),
      step: step('start', 'B', on(0, 10 * hour), { resumed: 'loaded' }),
    },
    {
      case: 'plays the event on now again in the next run of a daily rundown',
      events: twoEvents,
      from: { eventId: 'A', playback: 'resync', dayZero: jan1 },
      at: on(1, 9 * hour + 30 * minute),
      step: step('start', 'A', on(1, 9 * hour), { missed: ['B'] }),
    },
    {
      case: 'does not miss the event it was on, it was played',
      events: threeEvents,
      from: { eventId: 'A', playback: 'resync', dayZero: jan1 },
      at: on(0, 11 * hour + 30 * minute),
      step: step('start', 'C', on(0, 11 * hour), { missed: ['B'] }),
    },
    {
      case: 'misses none when the event it was on is gone, as what was played is unknown',
      events: threeEvents,
      from: { eventId: 'deleted', playback: 'resync', dayZero: jan1 },
      at: on(0, 11 * hour + 30 * minute),
      step: step('start', 'C', on(0, 11 * hour)),
    },
    {
      case: 'misses the event it waited for, it never played',
      events: threeEvents,
      from: { eventId: 'A', playback: 'resync', dayZero: jan1, wasPlaying: false },
      at: on(0, 11 * hour + 30 * minute),
      step: step('start', 'C', on(0, 11 * hour), { missed: ['A', 'B'] }),
    },
    {
      case: 'after a restart overnight, keeps the run it was in, waiting for its next rundown day',
      events: conference,
      from: { eventId: 'day 2 am', playback: 'resync', dayZero: jan1, wasPlaying: false },
      at: on(1, 23 * hour),
      step: step('wait', 'day 2 am', on(2, 9 * hour), { resumed: 'loaded' }),
    },
  ])('finding its place again, $case', (row) => {
    expect(decide(row)).toEqual(row.step);
  });
});

describe('findNextRollEvent()', () => {
  const rundownWith = (durations: number[]) => {
    const ids = durations.map((_, index) => String(index + 1));
    const rundown = makeRundown({
      entries: Object.fromEntries(
        durations.map((duration, index) => [
          ids[index],
          makeOntimeEvent({ id: ids[index], timeStart: index * 100, timeEnd: index * 100 + duration, duration }),
        ]),
      ),
      order: ids,
    });
    return { rundown, metadata: processRundown(rundown, []) };
  };

  test.each([
    { scenario: 'the event after the given one', durations: [10, 10, 10], fromId: '1', expected: '2' },
    { scenario: 'the first event after the last one', durations: [10, 10, 10], fromId: '3', expected: '1' },
    { scenario: 'the same event in a rundown with one event', durations: [10], fromId: '1', expected: '1' },
    { scenario: 'the first event without a given one', durations: [10, 10], fromId: undefined, expected: '1' },
    { scenario: 'the first event after an unknown one', durations: [10, 10], fromId: 'missing', expected: '1' },
    { scenario: 'the next event with a duration', durations: [10, 0, 0, 10], fromId: '1', expected: '4' },
  ])('finds $scenario', ({ durations, fromId, expected }) => {
    const { rundown, metadata } = rundownWith(durations);
    expect(findNextRollEvent(rundown, metadata, fromId)?.id).toBe(expected);
  });

  test('passes over a count to end event whose delay uses up its duration, as roll does', () => {
    const rundown = makeRundown({
      entries: {
        '1': makeOntimeEvent({ id: '1', timeStart: 0, timeEnd: 100, duration: 100 }),
        delay: makeOntimeDelay({ id: 'delay', duration: 10 }),
        '2': makeOntimeEvent({ id: '2', timeStart: 100, timeEnd: 110, duration: 10, countToEnd: true }),
        '3': makeOntimeEvent({ id: '3', timeStart: 200, timeEnd: 300, duration: 100 }),
      },
      order: ['1', 'delay', '2', '3'],
    });
    const metadata = processRundown(rundown, []);
    expect(findNextRollEvent({ ...rundown, entries: metadata.entries }, metadata, '1')?.id).toBe('3');
  });

  test('finds nothing when no event has a duration', () => {
    const { rundown, metadata } = rundownWith([0, 0]);
    expect(findNextRollEvent(rundown, metadata, '1')).toBeNull();
  });
});
