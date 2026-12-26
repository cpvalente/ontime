import { Playback, TimerPhase } from 'ontime-types';

import { getEventStatus, getIsLive } from '../eventStatus';

describe('getIsLive()', () => {
  it('is live once the event has started, also while paused or in overtime', () => {
    expect(getIsLive(Playback.Play, TimerPhase.Default)).toBe(true);
    expect(getIsLive(Playback.Pause, TimerPhase.Default)).toBe(true);
    expect(getIsLive(Playback.Roll, TimerPhase.Overtime)).toBe(true);
  });

  it('is not live while the event is only loaded or waits for its time in roll', () => {
    expect(getIsLive(Playback.Armed, TimerPhase.Default)).toBe(false);
    expect(getIsLive(Playback.Roll, TimerPhase.Pending)).toBe(false);
    expect(getIsLive(Playback.Stop, TimerPhase.None)).toBe(false);
  });
});

describe('getEventStatus()', () => {
  const upcoming = { isPast: false, isLoaded: false, isLive: true, timeToStart: 1000 };

  it('tells a loaded event from a live one', () => {
    expect(getEventStatus({ ...upcoming, isLoaded: true })).toBe('live');
    expect(getEventStatus({ ...upcoming, isLoaded: true, isLive: false })).toBe('loaded');
  });

  it('is due when the expected start has passed, and done once the show moved on', () => {
    expect(getEventStatus(upcoming)).toBe('future');
    expect(getEventStatus({ ...upcoming, timeToStart: 0 })).toBe('due');
    expect(getEventStatus({ ...upcoming, isPast: true, timeToStart: -1000 })).toBe('done');
  });
});
