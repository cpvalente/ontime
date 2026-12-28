import { type OntimeEvent, Playback, type RuntimeStore } from 'ontime-types';
import { MILLIS_PER_HOUR as hour, MILLIS_PER_MINUTE as minute } from 'ontime-utils';

import { toAutomationState } from '../../api-data/automation/utils/automation.utils.js';
import { makeRuntimeStoreData } from '../../stores/__mocks__/runtimeStore.mocks.js';
import { getLiveSummary } from '../tools/liveStatus.summary.js';

function summarise(timer: Partial<RuntimeStore['timer']>, current = 0, next = false, clock = 9 * hour) {
  const store = toAutomationState(makeRuntimeStoreData());
  return getLiveSummary({
    clock,
    timer: { ...store.timer, playback: Playback.Play, current: 4 * minute, ...timer },
    offset: { ...store.offset, current },
    eventNow: { cue: '2', title: 'Keynote', timeStart: 9 * hour, delay: 0 } as OntimeEvent,
    eventNext: next ? ({ cue: '3', title: '' } as OntimeEvent) : null,
  });
}

describe('getLiveSummary()', () => {
  it('says what is live, how late it is and what is next', () => {
    expect(summarise({}, 5 * minute, true)).toBe(
      'cue 2 "Keynote" is live, 00:04:00 remaining. The show is 00:05:00 behind schedule. Next: cue 3.',
    );
  });

  it('reports overtime, and a show which is ahead', () => {
    expect(summarise({ current: -30_000 }, -2 * minute)).toBe(
      'cue 2 "Keynote" is live, 00:00:30 over time. The show is 00:02:00 ahead of schedule.',
    );
  });

  it('says when an armed event is past its start, as the offset does not', () => {
    expect(summarise({ playback: Playback.Armed }, 0, false, 9 * hour + 8 * minute)).toBe(
      'cue 2 "Keynote" is loaded and armed, not started. It was due to start 00:08:00 ago.',
    );
  });

  it.each<[string, Partial<RuntimeStore['timer']>, string]>([
    ['nothing is loaded', { playback: Playback.Stop }, 'Nothing is loaded.'],
    ['an event is armed', { playback: Playback.Armed }, 'cue 2 "Keynote" is loaded and armed, not started.'],
    [
      'a roll is waiting',
      { playback: Playback.Roll, secondaryTimer: 10 * minute, current: null },
      'Roll is waiting to start cue 2 "Keynote" in 00:10:00.',
    ],
  ])('does not claim an offset when %s', (_case, timer, expected) => {
    expect(summarise(timer)).toBe(expected);
  });
});
