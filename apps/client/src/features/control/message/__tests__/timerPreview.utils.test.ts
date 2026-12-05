import { Playback, TimerPhase } from 'ontime-types';

import { getPreviewState, getShowsGroup } from '../timerPreview.utils';

describe('getPreviewState()', () => {
  it.each([
    { playback: Playback.Play, phase: TimerPhase.Default, blackout: false, expected: 'onAir' },
    { playback: Playback.Roll, phase: TimerPhase.Default, blackout: false, expected: 'onAir' },
    { playback: Playback.Pause, phase: TimerPhase.Default, blackout: false, expected: 'paused' },
    { playback: Playback.Stop, phase: TimerPhase.None, blackout: false, expected: 'stopped' },
    { playback: Playback.Armed, phase: TimerPhase.Default, blackout: false, expected: 'armed' },
    { playback: Playback.Roll, phase: TimerPhase.Pending, blackout: false, expected: 'waiting' },
    { playback: Playback.Pause, phase: TimerPhase.Overtime, blackout: false, expected: 'overtime' },
    { playback: Playback.Play, phase: TimerPhase.Overtime, blackout: true, expected: 'blackout' },
  ])('shows $expected for $playback, $phase, blackout $blackout', ({ playback, phase, blackout, expected }) => {
    expect(getPreviewState(playback, phase, blackout)).toBe(expected);
  });
});

describe('getShowsGroup()', () => {
  it('shows the group while it leads and nothing is swapped in', () => {
    expect(getShowsGroup(true, false, 'event', true)).toBe(true);
    expect(getShowsGroup(false, false, null, false)).toBe(false);
  });

  it('gives the main spot to what swap brings in', () => {
    expect(getShowsGroup(true, true, 'event', true)).toBe(false);
    expect(getShowsGroup(true, true, 'aux1', false)).toBe(false);
  });

  it('keeps the group when swap has nothing to bring in', () => {
    expect(getShowsGroup(true, true, null, false)).toBe(true);
    expect(getShowsGroup(true, true, 'event', false)).toBe(true);
  });
});
