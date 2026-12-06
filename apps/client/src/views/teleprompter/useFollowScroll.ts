import { useEffect, useRef } from 'react';

import { serverNow } from './serverClock';
import { generateCssTransition, positionInShown, type TeleprompterPosition } from './teleprompter.utils';

interface UseFollowScrollArgs extends TeleprompterPosition {
  /** null while another hook moves the rows */
  content: HTMLElement | null;
  /** the rows inside the content, which a command offsets for the transition to ease */
  rows: HTMLElement | null;
  rowHeight: number;
  /** a row to show instead of the position, given the row shown last frame and the position this frame */
  readHold?: (shown: number, position: number) => number | null;
}

/**
 * Moves the rows to the position, which is calculated from the transport and the clock, never measured from the page
 * A command moves the content at once and offsets the rows back, for the transition in the styles to ease them there
 * Playback, the clock moving the same sync on, is followed exactly
 */
export function useFollowScroll(args: UseFollowScrollArgs) {
  const latest = useRef(args);
  // hands the latest values to the frame loop, which runs for as long as the content exists
  useEffect(() => {
    latest.current = args;
  });

  const { content, rows } = args;

  // the frame loop is the only writer of the position of the rows
  useEffect(() => {
    if (!content || !rows) return;

    let shown = 0;
    let lastWritten = 0;
    // the first position, and a new row height, are placed rather than eased
    let lastRowHeight: number | null = null;
    let lastSync = latest.current.sync;
    let wasHeld = false;

    let frame = requestAnimationFrame(function loop() {
      const { readHold, rowHeight, sync, isBehind } = latest.current;
      const position = positionInShown(latest.current, serverNow(), shown);
      const held = readHold?.(shown, position) ?? null;
      shown = held ?? position;
      const desired = shown * rowHeight;
      // a new sync is a command, and letting go of the rows returns them to the position
      // the rows stay under a user scrolling them
      const shouldEase = held === null && (sync !== lastSync || wasHeld) && lastRowHeight === rowHeight;
      // the rows move on the compositor, smoothly between whole pixels
      if (desired !== lastWritten) {
        if (shouldEase) generateCssTransition(rows, desired - lastWritten);
        content.style.transform = `translate3d(0, ${-desired}px, 0)`;
        lastWritten = desired;
      }
      // a command for a script which has not arrived stays to ease once it does
      if (!isBehind) {
        lastRowHeight = rowHeight;
        lastSync = sync;
      }
      wasHeld = held !== null;
      frame = requestAnimationFrame(loop);
    });

    return () => {
      cancelAnimationFrame(frame);
      content.style.transform = '';
      rows.style.transition = '';
      rows.style.transform = '';
    };
  }, [content, rows]);
}
