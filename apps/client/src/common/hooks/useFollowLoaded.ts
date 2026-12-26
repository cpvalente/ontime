import { useThrottledCallback } from '@tanstack/react-pacer';
import { MaybeString } from 'ontime-types';
import { RefObject, useEffect, useRef, useState } from 'react';

import useFollowComponent from './useFollowComponent';

/** How far the loaded event may drift from where we placed it before we stop following */
const driftTolerance = 50;

interface UseFollowLoadedOptions {
  selectedEventId: MaybeString;
  /** space above the loaded event, needs a stable reference */
  getTopOffset: () => number;
}

interface FollowLoaded {
  /** the element which scrolls */
  scrollRef: RefObject<HTMLDivElement | null>;
  /** the element of the loaded event */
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

  const scrollToComponent = useFollowComponent({
    followRef: selectedRef,
    scrollRef,
    doFollow: !isPaused,
    getTopOffset,
    followTrigger: selectedEventId,
  });

  // go back to the top when nothing is loaded
  useEffect(() => {
    if (!selectedEventId && !isPaused) {
      scrollRef.current?.scrollTo(0, 0);
    }
  }, [selectedEventId, isPaused]);

  const follow = () => {
    if (selectedEventId) {
      scrollToComponent();
    }
    setIsPaused(false);
  };

  const pauseIfDrifted = () => {
    if (!selectedRef.current || !scrollRef.current) {
      return;
    }

    const selectedRect = selectedRef.current.getBoundingClientRect();
    const scrollerRect = scrollRef.current.getBoundingClientRect();
    // measured from where we would place the event
    const drift = selectedRect.top - scrollerRect.top - getTopOffset();
    setIsPaused(drift < -8 || drift > driftTolerance);
  };
  const handleUserScroll = useThrottledCallback(pauseIfDrifted, { wait: 1000, leading: false });

  return { scrollRef, selectedRef, isPaused, handleUserScroll, follow };
}
