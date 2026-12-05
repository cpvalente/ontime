import {
  MessageState,
  OntimeEvent,
  Playback,
  TimerPhase,
  TimerState,
  TimerType,
  runtimeStorePlaceholder,
} from 'ontime-types';
import { createEvent, createGroup } from 'ontime-utils';

import {
  getCardData,
  getCurrentAux,
  getEstimatedFontSize,
  getGroupTimerLeads,
  getSecondaryDisplay,
  getSecondaryTimerDisplay,
  getTimerSpots,
  getShowMessage,
  getShowModifiers,
  getTotalTime,
  resolveViewTimers,
  shouldPlayEndSound,
} from '../timer.utils';

describe('shouldPlayEndSound()', () => {
  test.each([TimerPhase.Default, TimerPhase.Warning, TimerPhase.Danger])(
    'sounds when a running timer goes into overtime from %s',
    (previousPhase) => {
      expect(shouldPlayEndSound(previousPhase, TimerPhase.Overtime)).toBe(true);
    },
  );

  it('stays silent on the first phase we see, a client could be joining mid-overtime', () => {
    expect(shouldPlayEndSound(null, TimerPhase.Overtime)).toBe(false);
  });

  it('stays silent when the phase was reset, a reload during overtime starts from none', () => {
    expect(shouldPlayEndSound(TimerPhase.None, TimerPhase.Overtime)).toBe(false);
  });

  it('stays silent for a roll timer waiting to start', () => {
    expect(shouldPlayEndSound(TimerPhase.Pending, TimerPhase.Overtime)).toBe(false);
  });

  it('sounds once, not on every update while in overtime', () => {
    expect(shouldPlayEndSound(TimerPhase.Overtime, TimerPhase.Overtime)).toBe(false);
  });

  it('stays silent on phases which are not the end of the timer', () => {
    expect(shouldPlayEndSound(TimerPhase.Default, TimerPhase.Warning)).toBe(false);
    expect(shouldPlayEndSound(TimerPhase.Warning, TimerPhase.Danger)).toBe(false);
    expect(shouldPlayEndSound(TimerPhase.Overtime, TimerPhase.None)).toBe(false);
  });
});

describe('getShowMessage()', () => {
  const message = { text: 'Wrap up', visible: true, blink: false, blackout: false, secondarySource: null, swap: false };

  it('shows a message which has text and is set visible', () => {
    expect(getShowMessage(message)).toBe(true);
  });

  it('hides a message which is not visible or has no text', () => {
    expect(getShowMessage({ ...message, visible: false })).toBe(false);
    expect(getShowMessage({ ...message, text: '' })).toBe(false);
  });
});

describe('getTotalTime()', () => {
  it('adds the time added by the operator to the planned duration', () => {
    expect(getTotalTime(60000, 5000)).toBe(65000);
    expect(getTotalTime(60000, -10000)).toBe(50000);
  });

  it('treats missing values as zero', () => {
    expect(getTotalTime(null, null)).toBe(0);
    expect(getTotalTime(60000, null)).toBe(60000);
  });
});

describe('getEstimatedFontSize()', () => {
  it('uses a smaller font for longer timers so they fit in the screen', () => {
    expect(getEstimatedFontSize('00:01:00')).toBeLessThan(getEstimatedFontSize('1:00'));
  });

  it('shrinks the timer to leave room for secondary content', () => {
    expect(getEstimatedFontSize('1:00', 'next up')).toBeLessThan(getEstimatedFontSize('1:00'));
  });
});

describe('getShowModifiers()', () => {
  const noModifiers = { showEndMessage: false, showFinished: false, showWarning: false, showDanger: false };

  it('flags the phase the timer is in when it counts down', () => {
    const args = [TimerType.CountDown, false] as const;
    expect(getShowModifiers(...args, TimerPhase.Warning, false, '', false)).toStrictEqual({
      ...noModifiers,
      showWarning: true,
    });
    expect(getShowModifiers(...args, TimerPhase.Danger, false, '', false)).toStrictEqual({
      ...noModifiers,
      showDanger: true,
    });
    expect(getShowModifiers(...args, TimerPhase.Overtime, false, '', false)).toStrictEqual({
      ...noModifiers,
      showFinished: true,
    });
    expect(getShowModifiers(...args, TimerPhase.Default, false, '', false)).toStrictEqual(noModifiers);
  });

  it('shows the end message only if overtime is frozen and a message is set', () => {
    const args = [TimerType.CountDown, false, TimerPhase.Overtime] as const;
    expect(getShowModifiers(...args, true, 'Time is up', false).showEndMessage).toBe(true);
    expect(getShowModifiers(...args, true, '', false).showEndMessage).toBe(false);
    expect(getShowModifiers(...args, false, 'Time is up', false).showEndMessage).toBe(false);
  });

  it('does not flag phases for timers where they have no meaning, unless counting to end', () => {
    expect(getShowModifiers(TimerType.CountUp, false, TimerPhase.Danger, false, '', false)).toStrictEqual(noModifiers);
    expect(getShowModifiers(TimerType.Clock, false, TimerPhase.Warning, false, '', false)).toStrictEqual(noModifiers);
    expect(getShowModifiers(TimerType.CountUp, true, TimerPhase.Danger, false, '', false).showDanger).toBe(true);
  });

  it('hides every modifier when the view is set to hide the phase', () => {
    expect(getShowModifiers(TimerType.CountDown, false, TimerPhase.Danger, true, 'msg', true)).toStrictEqual(
      noModifiers,
    );
  });
});

describe('getSecondaryDisplay()', () => {
  const message = (secondarySource: MessageState['timer']['secondarySource'], secondary = ''): MessageState => ({
    timer: { text: '', visible: false, blink: false, blackout: false, secondarySource, swap: false },
    secondary,
  });
  const display = (state: MessageState, hideSecondary = false) =>
    getSecondaryDisplay(state, 65000, 'min', false, false, hideSecondary);

  it('shows the selected aux timer as a countdown', () => {
    expect(display(message('aux1'))).toBe('00:01:05');
    expect(display(message('aux3'))).toBe('00:01:05');
  });

  it('shows the secondary message when it is the selected source', () => {
    expect(display(message('secondary', 'Camera 2 ready'))).toBe('Camera 2 ready');
  });

  it('shows nothing when there is no source, no message, or the view hides the secondary field', () => {
    expect(display(message(null))).toBeUndefined();
    expect(display(message('secondary', ''))).toBeUndefined();
    expect(display(message('aux1'), true)).toBeUndefined();
  });
});

describe('getCurrentAux()', () => {
  const auxTimer = { aux1: 1000, aux2: 2000, aux3: 3000 };
  const message = (secondarySource: MessageState['timer']['secondarySource']): MessageState => ({
    timer: { text: '', visible: false, blink: false, blackout: false, secondarySource, swap: false },
    secondary: '',
  });

  it('returns the aux timer selected as secondary source', () => {
    expect(getCurrentAux(message('aux1'), auxTimer)).toBe(1000);
    expect(getCurrentAux(message('aux2'), auxTimer)).toBe(2000);
    expect(getCurrentAux(message('aux3'), auxTimer)).toBe(3000);
  });

  it('returns null for any other source', () => {
    expect(getCurrentAux(message('secondary'), auxTimer)).toBeNull();
    expect(getCurrentAux(message(null), auxTimer)).toBeNull();
  });
});

describe('getCardData()', () => {
  const group = createGroup({ id: 'act-1', title: 'Act 1' });
  const entries = { [group.id]: group };
  const now = { ...createEvent({ title: 'Opening', custom: { speaker: 'Ann' } }, 0), parent: group.id } as OntimeEvent;
  const next = createEvent({ title: 'Keynote', custom: { speaker: 'Bob' } }, 1) as OntimeEvent;
  const card = (playback: Playback, phase: TimerPhase, main = 'title', secondary = 'custom-speaker') =>
    getCardData(now, next, main as keyof OntimeEvent, secondary as keyof OntimeEvent, playback, phase, entries);

  it('shows the running event as now and the following one as next', () => {
    expect(card(Playback.Play, TimerPhase.Default)).toMatchObject({
      showNow: true,
      nowMain: 'Opening',
      nowSecondary: 'Ann',
      showNext: true,
      nextMain: 'Keynote',
      nextSecondary: 'Bob',
    });
  });

  it('shows a loaded event as the upcoming one, with nothing running', () => {
    expect(card(Playback.Armed, TimerPhase.None)).toMatchObject({
      nowMain: undefined,
      nowSecondary: undefined,
      showNext: true,
      nextMain: 'Opening',
      nextSecondary: 'Ann',
    });
  });

  it('treats a roll timer which has not started as not running', () => {
    expect(card(Playback.Roll, TimerPhase.Pending)).toMatchObject({ nowMain: undefined, nextMain: 'Opening' });
  });

  it('shows nothing when playback is stopped', () => {
    expect(card(Playback.Stop, TimerPhase.None)).toMatchObject({ showNow: false, showNext: false });
  });

  it('can show the group title as secondary text', () => {
    expect(card(Playback.Play, TimerPhase.Default, 'title', 'parent').nowSecondary).toBe('Act 1');
  });

  it('hides the cards when the view has no main source', () => {
    expect(card(Playback.Play, TimerPhase.Default, 'none')).toMatchObject({ showNow: false, showNext: false });
  });

  it('hides the next card when there is nothing to show in it', () => {
    const result = getCardData(now, null, 'title', 'none', Playback.Play, TimerPhase.Default, entries);
    expect(result).toMatchObject({ showNow: true, showNext: false });
  });
});

describe('getTimerSpots()', () => {
  it('keeps the timer in the main spot without swap', () => {
    expect(getTimerSpots('10:00', 'Q&A', false, true)).toEqual({
      main: '10:00',
      secondary: 'Q&A',
      isSwapped: false,
      fitMain: false,
    });
  });

  it('swaps the timer and a message, fitting the message to the main spot', () => {
    expect(getTimerSpots('10:00', 'Q&A', true, true)).toEqual({
      main: 'Q&A',
      secondary: '10:00',
      isSwapped: true,
      fitMain: true,
    });
  });

  it('swaps the timer and an auxiliary timer, which keeps the timer sizing', () => {
    expect(getTimerSpots('10:00', '05:00', true, false)).toEqual({
      main: '05:00',
      secondary: '10:00',
      isSwapped: true,
      fitMain: false,
    });
  });

  it('keeps the timer in the main spot when there is nothing to swap with', () => {
    expect(getTimerSpots('10:00', undefined, true, true)).toEqual({
      main: '10:00',
      secondary: undefined,
      isSwapped: false,
      fitMain: false,
    });
  });
});

describe('resolveViewTimers()', () => {
  const eventTime: TimerState = { ...runtimeStorePlaceholder.timer, current: 60_000, elapsed: 0 };
  const groupTime: TimerState = {
    ...runtimeStorePlaceholder.timer,
    current: 600_000,
    elapsed: 0,
    phase: TimerPhase.Default,
    playback: Playback.Play,
  };
  const event = { time: eventTime, timerType: TimerType.CountDown, countToEnd: false };
  const group = { time: groupTime, timerType: TimerType.CountDown };
  const noMessage = { swap: false, secondarySource: null };

  it('keeps the event timer and the swap as they are without a group timer', () => {
    expect(resolveViewTimers(event, { time: null, timerType: TimerType.None }, { ...noMessage, swap: true })).toEqual({
      main: { ...event, isGroup: false },
      secondary: null,
      swap: true,
    });
  });

  it('leads with the group timer and moves the event timer to the secondary line', () => {
    const { main, secondary, swap } = resolveViewTimers(event, group, noMessage);
    expect(main).toMatchObject({ time: groupTime, timerType: TimerType.CountDown, isGroup: true });
    expect(secondary).toMatchObject({ time: eventTime, timerType: TimerType.CountDown, isGroup: false });
    expect(swap).toBe(false);
  });

  it('brings the event timer back to the main spot on swap', () => {
    const countUpEvent = { ...event, timerType: TimerType.CountUp, countToEnd: true };
    const { main, secondary, swap } = resolveViewTimers(countUpEvent, group, { ...noMessage, swap: true });
    expect(main).toEqual({ ...countUpEvent, isGroup: false });
    expect(secondary).toMatchObject({ time: groupTime, isGroup: true });
    expect(swap).toBe(false);
  });

  it('gives the secondary line to the operator source, which swap then acts on', () => {
    const { main, secondary, swap } = resolveViewTimers(event, group, { swap: true, secondarySource: 'aux1' });
    expect(main.isGroup).toBe(true);
    expect(secondary).toBeNull();
    expect(swap).toBe(true);
  });

  test.each([TimerType.Clock, TimerType.None])(
    'shows a %s event as a count down on the secondary line',
    (timerType) => {
      const { secondary } = resolveViewTimers({ ...event, timerType }, group, noMessage);
      expect(secondary?.timerType).toBe(TimerType.CountDown);
    },
  );

  it('keeps a count up event counting up on the secondary line', () => {
    const { secondary } = resolveViewTimers({ ...event, timerType: TimerType.CountUp }, group, noMessage);
    expect(secondary?.timerType).toBe(TimerType.CountUp);
  });

  test.each([TimerPhase.Warning, TimerPhase.Danger])(
    'drops the %s phase the group timer mirrors from the event before it starts',
    (phase) => {
      const { main } = resolveViewTimers(event, { ...group, time: { ...groupTime, phase } }, noMessage);
      expect(getShowModifiers(main.timerType, main.countToEnd, main.time.phase, false, '', false)).toMatchObject({
        showWarning: false,
        showDanger: false,
      });
    },
  );

  test.each([TimerType.CountDown, TimerType.CountUp])('flags overtime on a %s group timer', (timerType) => {
    const overtime = { time: { ...groupTime, phase: TimerPhase.Overtime }, timerType };
    const { main } = resolveViewTimers(event, overtime, noMessage);
    expect(main.timerType).toBe(timerType);
    expect(getShowModifiers(main.timerType, main.countToEnd, main.time.phase, false, '', false).showFinished).toBe(
      true,
    );
  });
});

describe('getGroupTimerLeads()', () => {
  it('is false only when there is no group timer or swap brings the event timer back', () => {
    expect(getGroupTimerLeads(false, { swap: false, secondarySource: null })).toBe(false);
    expect(getGroupTimerLeads(true, { swap: true, secondarySource: null })).toBe(false);
    expect(getGroupTimerLeads(true, { swap: false, secondarySource: null })).toBe(true);
    expect(getGroupTimerLeads(true, { swap: true, secondarySource: 'secondary' })).toBe(true);
  });
});

describe('getSecondaryTimerDisplay()', () => {
  const time: TimerState = { ...runtimeStorePlaceholder.timer, current: 50_000, elapsed: 10_000 };

  it('shows the remaining time when counting down and the elapsed time when counting up', () => {
    const countDown = { time, timerType: TimerType.CountDown, countToEnd: false, isGroup: false };
    expect(getSecondaryTimerDisplay(countDown, 'min', false, false, false)).toBe('00:00:50');
    expect(getSecondaryTimerDisplay({ ...countDown, timerType: TimerType.CountUp }, 'min', false, false, false)).toBe(
      '00:00:10',
    );
  });

  it('shows nothing when the view hides the secondary field', () => {
    const countDown = { time, timerType: TimerType.CountDown, countToEnd: false, isGroup: false };
    expect(getSecondaryTimerDisplay(countDown, 'min', false, false, true)).toBeUndefined();
  });
});
