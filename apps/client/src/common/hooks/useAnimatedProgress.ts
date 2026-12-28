import { MaybeNumber, Playback } from 'ontime-types';
import { useEffect, useState } from 'react';

import { getTimerAge } from '../stores/runtime';
import { getProgress } from '../utils/getProgress';
import { useIsLive, usePlayback } from './useSocket';

/**
 * Returns the live completion percentage (0–100) of the running timer, between the seconds the store counts.
 */
export function useAnimatedProgress(current: MaybeNumber, duration: MaybeNumber): number {
  const isLive = useIsLive();
  const playback = usePlayback();
  const [, setTick] = useState(0);

  // There is only something to animate while a timer is counting down towards 0, which it is not while roll waits.
  const isRunning = isLive && playback !== Playback.Pause;
  const shouldAnimate = isRunning && current !== null && current > 0 && duration !== null;

  // while counting down, re-render every animation frame so the derived progress stays smooth
  useEffect(() => {
    if (!shouldAnimate) {
      return;
    }
    let frame = requestAnimationFrame(function tick() {
      setTick((value) => value + 1);
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [shouldAnimate]);

  return getProgress(shouldAnimate ? current - getTimerAge() : current, duration);
}
