import { Playback, TimerPhase } from 'ontime-types';

import { getEventStatus, getIsDue, getIsLive } from '../eventStatus';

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
  const upcoming = { isPast: false, isLoaded: false, isLive: true };

  it('tells a loaded event from a live one', () => {
    expect(getEventStatus({ ...upcoming, isLoaded: true })).toBe('live');
    expect(getEventStatus({ ...upcoming, isLoaded: true, isLive: false })).toBe('loaded');
  });

  it('tells what has passed from what is to come, also before the loaded event starts', () => {
    expect(getEventStatus(upcoming)).toBe('future');
    expect(getEventStatus({ ...upcoming, isPast: true })).toBe('done');
    expect(getEventStatus({ ...upcoming, isPast: true, isLive: false })).toBe('done');
  });
});

describe('getIsDue()', () => {
  it('is due from the moment it was expected to start', () => {
    expect(getIsDue(1)).toBe(false);
    expect(getIsDue(0)).toBe(true);
    expect(getIsDue(-1000)).toBe(true);
  });
});
