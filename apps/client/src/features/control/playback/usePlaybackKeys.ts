import { useHotkeys } from '@mantine/hooks';
import { useEffect } from 'react';

import { setPlayback } from '../../../common/hooks/useSocket';
import { runtimeStore } from '../../../common/stores/runtime';
import { getPlaybackControlState } from './playbackControl.utils';

const openOverlay = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]';
const pressable = 'button, a, summary, [role="button"], [role="checkbox"], [role="switch"], [role="combobox"]';

function isFocusOn(event: KeyboardEvent, selector: string): boolean {
  return event.target instanceof Element && event.target.closest(selector) !== null;
}

/** A button clicked with a pointer keeps the focus, and Space would press it again instead of starting the show */
function releaseClickedButton(event: MouseEvent) {
  const isPointerClick = event.detail > 0;
  if (isPointerClick && event.target instanceof Element) event.target.closest('button')?.blur();
}

/**
 * Space is the Next button and N loads the next event. Esc does nothing, so leaving a field never stops the show
 * Call it from a plain function component: React 19 production builds update useEffectEvent,
 * which useHotkeys relies on, only there
 */
export function usePlaybackKeys(isEnabled: boolean) {
  // reads the state on a key press, so its owner does not render with playback
  const getControls = () => {
    const { timer, rundown } = runtimeStore.getState();
    return getPlaybackControlState({
      playback: timer.playback,
      numEvents: rundown.numEvents,
      selectedEventIndex: rundown.selectedEventIndex,
      timerPhase: timer.phase,
    });
  };

  const handleGo = (event: KeyboardEvent) => {
    // Space presses the focused button
    if (isFocusOn(event, pressable) || document.querySelector(openOverlay)) return;
    event.preventDefault();
    // a held key auto-repeats, which must not skip cues
    if (event.repeat) return;
    const { disableGo, goAction } = getControls();
    if (!disableGo) goAction();
  };

  const handleNext = (event: KeyboardEvent) => {
    // a select finds its options as you type
    if (isFocusOn(event, '[role="combobox"]') || document.querySelector(openOverlay)) return;
    event.preventDefault();
    if (!event.repeat && !getControls().disableNext) setPlayback.next();
  };

  // a clicked button gives the keyboard back, so that Space reaches the show
  useEffect(() => {
    if (!isEnabled) return;
    // on the way down, as the buttons of a row stop the event
    document.addEventListener('click', releaseClickedButton, { capture: true });
    return () => document.removeEventListener('click', releaseClickedButton, { capture: true });
  }, [isEnabled]);

  useHotkeys(
    isEnabled
      ? [
          ['Space', handleGo, { preventDefault: false }],
          ['N', handleNext, { preventDefault: false }],
        ]
      : [],
  );
}
