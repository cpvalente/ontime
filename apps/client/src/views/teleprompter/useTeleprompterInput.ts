import { useThrottler } from '@tanstack/react-pacer';
import { type RefObject, useEffect, useRef } from 'react';

import { resolveTeleprompterKey, type TeleprompterViewCommand } from './teleprompter.keymap';
import { linesPerScreen, wheelToLines } from './teleprompter.utils';
import type { TeleprompterControlInput } from './useUserScroll';

interface UseTeleprompterInputArgs {
  screen: HTMLElement | null;
  onCommand?: (command: TeleprompterViewCommand) => void;
  /** the user scrolling the script by finger or wheel, every move rather than grouped like the scroll commands */
  control?: TeleprompterControlInput;
  rowHeight: number;
}

/** At most one scroll command is sent per this interval, the first straight away, so a fast spin does not flood the server */
const scrollIntervalMs = 50;
/** How long the wheel rests before the user lets go of the script */
const wheelRestMs = 150;

const ignoredTags = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    ignoredTags.has(target.tagName) ||
    target.isContentEditable ||
    target.closest('[role="combobox"], [role="listbox"]') !== null
  );
}

export function isDialogOpen(): boolean {
  return document.querySelector('[role="dialog"]') !== null;
}

/**
 * Keeps the page at its size, so a pinch never zooms the script away from the reading line
 * A pinch on a trackpad, or Ctrl and the wheel, is a wheel event with the Ctrl key; Safari sends its own gesture events
 * A pinch on a touch screen is stopped in the styles, with touch-action
 */
export function usePreventPinchZoom() {
  useEffect(() => {
    const preventZoom = (event: Event) => {
      if (event instanceof WheelEvent && !event.ctrlKey) return;
      event.preventDefault();
    };
    // the listener must not be passive, or the browser zooms before it can be prevented
    window.addEventListener('wheel', preventZoom, { passive: false });
    document.addEventListener('gesturestart', preventZoom);
    document.addEventListener('gesturechange', preventZoom);
    return () => {
      window.removeEventListener('wheel', preventZoom);
      document.removeEventListener('gesturestart', preventZoom);
      document.removeEventListener('gesturechange', preventZoom);
    };
  }, []);
}

export function useTeleprompterInput(args: UseTeleprompterInputArgs) {
  const latest = useRef(args);
  // keeps the latest values for the listeners, which are registered once
  useEffect(() => {
    latest.current = args;
  });

  const { screen } = args;
  const hasCommands = Boolean(args.onCommand);

  // lines moved and not sent yet, which the throttled command sends as one
  const unsentLines = useRef(0);
  const scrollThrottler = useThrottler(
    (unsent: RefObject<number>) => {
      const { control, onCommand } = latest.current;
      const lines = control ? control.commit() : unsent.current;
      unsent.current = 0;
      if (lines) onCommand?.({ type: 'scroll', lines });
    },
    { wait: scrollIntervalMs },
  );

  // maps keyboard shortcuts to commands
  useEffect(() => {
    if (!hasCommands) return;

    function handleKeyDown(event: KeyboardEvent) {
      const { onCommand, rowHeight } = latest.current;
      if (!onCommand || isDialogOpen()) return;
      // Space always plays and pauses, even with a button focused
      if (isTypingTarget(event.target)) return;

      const action = resolveTeleprompterKey(event);
      if (!action) return;

      event.preventDefault();
      if (action.type === 'page') {
        onCommand({ type: 'scroll', lines: action.direction * linesPerScreen(window.innerHeight, rowHeight) });
      } else {
        onCommand(action.command);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasCommands]);

  // sends the mouse wheel, scroll controllers which act as one, and a finger or pen dragging the script,
  // as throttled scroll commands
  useEffect(() => {
    if (!screen || !hasCommands) return;

    let wheelRest: ReturnType<typeof setTimeout> | undefined;
    function handleWheel(event: WheelEvent) {
      const { rowHeight } = latest.current;
      // a pinch on a trackpad never scrolls, see usePreventPinchZoom
      if (event.ctrlKey || isDialogOpen()) return;
      const screenLines = linesPerScreen(window.innerHeight, rowHeight);
      const lines = wheelToLines(event.deltaY, event.deltaMode, rowHeight, screenLines);
      if (lines === 0) return;
      scroll(lines);
      clearTimeout(wheelRest);
      wheelRest = setTimeout(() => {
        // a finger still on the script keeps control
        if (!drag) release();
      }, wheelRestMs);
    }

    // a mouse uses its wheel, so a click never becomes a drag
    let drag: { pointerId: number; y: number; direction: 1 | -1 } | null = null;
    function handlePointerDown(event: PointerEvent) {
      if (event.pointerType === 'mouse' || !event.isPrimary || isDialogOpen()) return;
      // the controls over the script keep their taps
      if (!(event.target instanceof Element) || !event.target.closest('.teleprompter__scroller')) return;
      // the screen still hears the finger lift when the row it touched is replaced
      screen?.setPointerCapture(event.pointerId);
      // the script follows the finger, also on a screen flipped upside down
      const direction = screen?.closest('.teleprompter--flip-v') ? -1 : 1;
      drag = { pointerId: event.pointerId, y: event.clientY, direction };
    }
    function handlePointerMove(event: PointerEvent) {
      const { rowHeight } = latest.current;
      if (event.pointerId !== drag?.pointerId || rowHeight <= 0) return;
      const lines = ((drag.y - event.clientY) / rowHeight) * drag.direction;
      drag.y = event.clientY;
      if (lines === 0) return;
      scroll(lines);
    }
    function handlePointerUp(event: PointerEvent) {
      if (event.pointerId === drag?.pointerId) endDrag();
    }
    function endDrag() {
      drag = null;
      clearTimeout(wheelRest);
      release();
    }

    function scroll(lines: number) {
      latest.current.control?.by(lines);
      unsentLines.current += lines;
      scrollThrottler.maybeExecute(unsentLines);
    }

    function release() {
      scrollThrottler.flush();
      latest.current.control?.end();
    }

    screen.addEventListener('wheel', handleWheel, { passive: true });
    screen.addEventListener('pointerdown', handlePointerDown);
    screen.addEventListener('pointermove', handlePointerMove);
    screen.addEventListener('pointerup', handlePointerUp);
    screen.addEventListener('pointercancel', handlePointerUp);
    screen.addEventListener('lostpointercapture', handlePointerUp);
    return () => {
      screen.removeEventListener('wheel', handleWheel);
      screen.removeEventListener('pointerdown', handlePointerDown);
      screen.removeEventListener('pointermove', handlePointerMove);
      screen.removeEventListener('pointerup', handlePointerUp);
      screen.removeEventListener('pointercancel', handlePointerUp);
      screen.removeEventListener('lostpointercapture', handlePointerUp);
      clearTimeout(wheelRest);
      scrollThrottler.cancel();
      unsentLines.current = 0;
      // no lift or rest will arrive, and a held control would keep the controller from following the server
      latest.current.control?.end();
    };
  }, [screen, hasCommands, scrollThrottler]);
}
