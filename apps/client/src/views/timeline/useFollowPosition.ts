import { useThrottledCallback } from '@tanstack/react-pacer';
import { useCallback, useRef, useState } from 'react';

import { clamp } from '../../common/utils/math';

/** How far someone may scroll before we stop following */
const driftTolerance = 50;

interface UseFollowPositionOptions {
  isEnabled: boolean;
  /** space to keep before the position */
  leadingSpace: number;
}

/** Keeps a moving position of the timeline on screen, until someone scrolls away */
export function useFollowPosition({ isEnabled, leadingSpace }: UseFollowPositionOptions) {
  const [isPaused, setIsPaused] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const positionRef = useRef(0);
  // a check may be pending when someone asks to follow
  const isCheckPending = useRef(false);

  const getTarget = useCallback(() => {
    if (!scrollRef.current) return 0;
    const { scrollWidth, clientWidth } = scrollRef.current;
    return clamp(positionRef.current - leadingSpace, 0, Math.max(scrollWidth - clientWidth, 0));
  }, [leadingSpace]);

  const scrollToTarget = useCallback(() => {
    if (!scrollRef.current) return;
    const left = getTarget();
    const isFar = Math.abs(scrollRef.current.scrollLeft - left) > driftTolerance;
    scrollRef.current.scrollTo({ left, behavior: isFar ? 'smooth' : 'auto' });
  }, [getTarget]);

  const followPosition = useCallback(
    (position: number) => {
      positionRef.current = position;
      if (isEnabled && !isPaused) {
        scrollToTarget();
      }
    },
    [isEnabled, isPaused, scrollToTarget],
  );

  const follow = () => {
    isCheckPending.current = false;
    setIsPaused(false);
    scrollToTarget();
  };

  const pauseIfDrifted = () => {
    if (!scrollRef.current || !isCheckPending.current) return;
    isCheckPending.current = false;
    setIsPaused(Math.abs(scrollRef.current.scrollLeft - getTarget()) > driftTolerance);
  };
  const checkDrift = useThrottledCallback(pauseIfDrifted, { wait: 1000, leading: false });

  const pause = () => setIsPaused(true);

  const handleUserScroll = () => {
    // stop right away, following would fight with whoever scrolls
    pause();
    isCheckPending.current = true;
    checkDrift();
  };

  return { scrollRef, isPaused, followPosition, follow, pause, handleUserScroll };
}
