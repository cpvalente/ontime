import { EndAction, Playback, RuntimeStore, SimpleTimerState, TimerState, runtimeStorePlaceholder } from 'ontime-types';
import { countAuxTimer, countTimer } from 'ontime-utils';
import isEqual from 'react-fast-compare';
import { createWithEqualityFn, useStoreWithEqualityFn } from 'zustand/traditional';

const deepCompare = <T>(a: T, b: T) => isEqual(a, b);

export const runtimeStore = createWithEqualityFn<RuntimeStore>(
  () => ({
    ...runtimeStorePlaceholder,
  }),
  deepCompare,
);

export const useRuntimeStore = <T>(selector: (state: RuntimeStore) => T) =>
  useStoreWithEqualityFn(runtimeStore, selector, deepCompare);

/**
 * Allows patching a property of the runtime store
 */
export function patchRuntimeProperty<K extends keyof RuntimeStore>(key: K, value: RuntimeStore[K]) {
  runtimeStore.setState({ [key]: value });
}

const countedKeys = ['timer', 'auxtimer1', 'auxtimer2', 'auxtimer3'] as const;
type CountedKey = (typeof countedKeys)[number];

const countTimeouts: Partial<Record<CountedKey, ReturnType<typeof setTimeout>>> = {};
let clockTimeout: ReturnType<typeof setTimeout> | undefined;
let timerCountedAt = 0;

/** For what moves within a second, how long ago the timer in the store was true */
export const getTimerAge = () => performance.now() - timerCountedAt;

let publishedClock = { clock: runtimeStorePlaceholder.clock, trueAt: performance.now() };

/** The last clock the server sent, the one in the store stands still in overtime while the server is silent */
export const getPublishedClock = () => publishedClock;

/** The server sends a timer as it shows another second, so the next ones are whole seconds after */
const untilNextCount = (ms: number) => 1001 - (ms % 1000);

/**
 * Applies what the server sent, its timers count on from there
 * @param age - how long ago the server sent it, in ms
 */
export function patchRuntime(patch: Partial<RuntimeStore>, age = 0) {
  runtimeStore.setState(patch);
  const trueAt = performance.now() - age;
  if (patch.clock !== undefined) publishedClock = { clock: patch.clock, trueAt };
  for (const key of countedKeys) {
    const timer = patch[key];
    if (timer) countOn(key, timer, trueAt);
  }
  if (patch.clock !== undefined) countClock();
}

/** Always counts from what was sent, so it does not drift */
function countOn(key: CountedKey, sent: TimerState | SimpleTimerState, trueAt: number) {
  clearTimeout(countTimeouts[key]);
  countTimeouts[key] = undefined;
  const now = performance.now();
  const ms = now - trueAt;
  const { eventNow } = runtimeStore.getState();
  const hasEndAction = eventNow !== null && eventNow.endAction !== EndAction.None;
  const counted = 'direction' in sent ? countAuxTimer(sent, ms) : countTimer(sent, ms, hasEndAction);
  if (counted === sent) return;

  runtimeStore.setState({ [key]: counted });
  countTimeouts[key] = setTimeout(countOn, untilNextCount(ms), key, sent, trueAt);
  if (key === 'timer') {
    timerCountedAt = now;
    countClock();
  }
}

/**
 * Keeps the times until something is expected falling while the server is silent
 * In a pause and in overtime what is expected moves with the clock, so the clock waits for the server to send both
 */
function countClock() {
  clearTimeout(clockTimeout);
  const { playback, current } = runtimeStore.getState().timer;
  if (playback === Playback.Pause) return;

  const isOvertime = playback === Playback.Play && current !== null && current < 0;
  // just past 0, or rounding shows a second left
  const countedUntil = isOvertime ? timerCountedAt + current + 1 : performance.now();
  const ms = Math.max(0, countedUntil - publishedClock.trueAt);
  runtimeStore.setState({ clock: publishedClock.clock + ms });
  // the times change together with a timer which counts
  if (!countTimeouts.timer) clockTimeout = setTimeout(countClock, untilNextCount(ms));
}
