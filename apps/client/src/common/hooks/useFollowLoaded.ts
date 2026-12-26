import { useDebouncer } from '@tanstack/react-pacer';
import { MaybeString } from 'ontime-types';
import { RefObject, useCallback, useEffect, useRef, useState } from 'react';

import { useViewOptionsStore } from '../stores/viewOptions';

/** How far the loaded event may drift from where we placed it before we stop following */
const driftTolerance = 50;

interface UseFollowLoadedOptions {
  selectedEventId: MaybeString;
  /** space above the loaded event, needs a stable reference */
  getTopOffset: () => number;
}

interface FollowLoaded {
  scrollRef: RefObject<HTMLDivElement | null>;
  selectedRef: RefObject<HTMLDivElement | null>;
  /** someone scrolled away, the list stays until they ask to follow again */
  isPaused: boolean;
  /** called when someone scrolls, eg: wheel and touch. A scroll event would include our own */
  handleUserScroll: () => void;
  follow: () => void;
}

/** Keeps the loaded event of a list on screen */
export function useFollowLoaded({ selectedEventId, getTopOffset }: UseFollowLoadedOptions): FollowLoaded {
  const [isPaused, setIsPaused] = useState(false);
  const selectedRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const isMirrored = useViewOptionsStore((state) => state.mirror);

  /** How far the loaded event is from where we place it */
  const getDrift = useCallback(() => {
    if (!selectedRef.current || !scrollRef.current) return null;

    const selectedRect = selectedRef.current.getBoundingClientRect();
    const scrollerRect = scrollRef.current.getBoundingClientRect();
    // a mirrored view is upside down, so the list starts at the bottom of the screen
    const distance = isMirrored ? scrollerRect.bottom - selectedRect.bottom : selectedRect.top - scrollerRect.top;
    return distance - getTopOffset();
  }, [getTopOffset, isMirrored]);

  const scrollToSelected = useCallback(() => {
    const drift = getDrift();
    if (drift === null) return;
    scrollRef.current?.scrollBy({ top: drift, behavior: 'smooth' });
  }, [getDrift]);

  // follow the loaded event, or go back to the top when nothing is loaded
  useEffect(() => {
    if (isPaused) return;
    if (!selectedEventId) {
      scrollRef.current?.scrollTo(0, 0);
      return;
    }
    // after layout, so that the measured positions are up to date
    window.requestAnimationFrame(scrollToSelected);
  }, [selectedEventId, isPaused, scrollToSelected]);

  const pauseIfDrifted = () => {
    const drift = getDrift();
    if (drift === null) return;
    setIsPaused(drift < -8 || drift > driftTolerance);
  };
  // once scrolling stops, a smooth scroll has not moved the view when it starts
  const driftCheck = useDebouncer(pauseIfDrifted, { wait: 1000 });

  const follow = () => {
    // a check from an earlier scroll would pause again
    driftCheck.cancel();
    if (selectedEventId) {
      scrollToSelected();
    }
    setIsPaused(false);
  };

  return { scrollRef, selectedRef, isPaused, handleUserScroll: () => driftCheck.maybeExecute(), follow };
}
