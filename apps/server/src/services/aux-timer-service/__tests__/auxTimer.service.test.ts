import { RuntimeStore, SimpleDirection, SimplePlayback } from 'ontime-types';

import { createAuxTimerService } from '../auxTimer.service.js';

describe('auxTimerService', () => {
  let emit: ReturnType<typeof vi.fn>;
  let save: ReturnType<typeof vi.fn>;
  let service: ReturnType<typeof createAuxTimerService>;

  beforeEach(() => {
    // running timers tick on an interval
    vi.useFakeTimers();
    emit = vi.fn();
    save = vi.fn();
    service = createAuxTimerService(emit, () => 0, save);
  });

  afterEach(() => {
    service.dispose();
    vi.useRealTimers();
  });

  const lastPatch = () => emit.mock.calls.at(-1)?.[0] as Partial<RuntimeStore>;

  it('broadcasts the name of each aux timer', () => {
    service.loadNames(['Speaker', 'Break', 'Q&A']);

    expect(lastPatch().auxtimer1?.name).toBe('Speaker');
    expect(lastPatch().auxtimer2?.name).toBe('Break');
    expect(lastPatch().auxtimer3?.name).toBe('Q&A');
  });

  it('stops broadcasting ticks when disposed', () => {
    service = createAuxTimerService(emit, Date.now, save);
    service.start(1);
    vi.advanceTimersByTime(1100);
    expect(emit).toHaveBeenCalledTimes(2);

    service.dispose();
    vi.advanceTimersByTime(1000);
    expect(emit).toHaveBeenCalledTimes(2);
  });

  it('saves every timer on each command', () => {
    service.setTime(1000, 2);
    service.start(2);

    expect(save).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenLastCalledWith([
      expect.objectContaining({ playback: SimplePlayback.Stop }),
      expect.objectContaining({ playback: SimplePlayback.Start, duration: 1000, startedAt: 0 }),
      expect.objectContaining({ playback: SimplePlayback.Stop }),
    ]);
  });

  it('resumes from saved timers, keeping the names', () => {
    const stopped = {
      playback: SimplePlayback.Stop,
      direction: SimpleDirection.CountDown,
      duration: 1000,
      value: 1000,
      startedAt: null,
    };

    service.loadNames(['Speaker', '', '']);
    service.resume([{ ...stopped, playback: SimplePlayback.Start, startedAt: -200 }, stopped, stopped]);

    expect(lastPatch().auxtimer1).toMatchObject({ name: 'Speaker', playback: SimplePlayback.Start, current: 800 });
    expect(save).not.toHaveBeenCalled();
  });

  describe('running a timer', () => {
    beforeEach(() => {
      vi.setSystemTime(0);
      service = createAuxTimerService(emit, Date.now, save);
      service.setTime(10_000, 1);
    });

    /** the timer is sent within a tick of showing another second */
    const lastShown = () => Math.ceil((lastPatch().auxtimer1?.current ?? 0) / 1000);

    it('is sent once a second, when it shows another one', () => {
      service.start(1);
      vi.advanceTimersByTime(300);
      emit.mockClear();

      vi.advanceTimersByTime(650);
      expect(emit).not.toHaveBeenCalled();
      vi.advanceTimersByTime(100);
      expect(emit).toHaveBeenCalledTimes(1);
      expect(lastShown()).toBe(9);
    });

    it('holds its value while paused, and counts on from it', () => {
      service.start(1);
      vi.advanceTimersByTime(3000);
      expect(service.pause(1)).toMatchObject({ playback: SimplePlayback.Pause, current: 7000 });

      vi.advanceTimersByTime(5000);
      expect(service.start(1).current).toBe(7000);
      vi.advanceTimersByTime(1100);
      expect(lastShown()).toBe(6);
    });

    it('adds time to the current value, a stop still returns to the time set', () => {
      service.start(1);
      vi.advanceTimersByTime(1000);

      expect(service.addTime(5000, 1).current).toBe(14_000);
      expect(service.stop(1)).toMatchObject({ current: 10_000, duration: 10_000 });
    });

    it('turns a running timer around from its current value', () => {
      service.start(1);
      vi.advanceTimersByTime(4000);

      expect(service.setDirection(SimpleDirection.CountUp, 1)).toMatchObject({ current: 6000 });
      vi.advanceTimersByTime(1100);
      expect(lastPatch().auxtimer1?.direction).toBe(SimpleDirection.CountUp);
      expect(lastShown()).toBe(8);
    });

    it('ticks only the running timers, until the last one stops running', () => {
      service.start(1);
      service.start(3);

      vi.advanceTimersByTime(1100);
      expect(Object.keys(lastPatch())).toEqual(['auxtimer1', 'auxtimer3']);

      service.pause(1);
      vi.advanceTimersByTime(1100);
      expect(Object.keys(lastPatch())).toEqual(['auxtimer3']);

      service.stop(3);
      emit.mockClear();
      vi.advanceTimersByTime(2000);
      expect(emit).not.toHaveBeenCalled();
    });

    it('sends added time to the timer it names', () => {
      service.addTime(1000, 2);

      expect(Object.keys(lastPatch())).toEqual(['auxtimer2']);
    });
  });
});
