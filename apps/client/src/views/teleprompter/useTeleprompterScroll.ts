import type { TeleprompterSync } from 'ontime-types';
import { syncPositionAt, type TeleprompterLayout } from 'ontime-utils';
import { useCallback, useEffect, useMemo, useRef } from 'react';

import { runtimeStore } from '../../common/stores/runtime';
import { serverNow } from './serverClock';
import { easeTowards, frameDeltaSeconds, rowInShown } from './teleprompter.utils';

interface UseTeleprompterScrollArgs {
  scroller: HTMLElement | null;
  content: HTMLElement | null;
  sync: TeleprompterSync;
  scriptLayout: TeleprompterLayout;
  isBehind: boolean;
  layout: TeleprompterLayout;
  rowHeight: number;
  fallbackRow?: number;
  onUserScroll?: (row: number) => void;
}

/** Below this, a difference in the scroll position is rounding rather than someone scrolling */
const userScrollPx = 2;
/** How long a hand scroll rests before it moves the position, so a scroll renders the view once rather than every frame */
const userScrollCommitMs = 150;
/** How long a scroll sent to the server is shown without an answer, after which the screen trusts the server again */
const sentScrollMs = 1000;

/**
 * The position is calculated from the transport and the clock, the page is never measured to find it
 * @returns showSentScroll, which shows a scroll command sent to the server straight away, until the server answers it
 * @returns drag, which keeps the rows of a controller under a finger dragging the script, see DragHold
 */
export function useTeleprompterScroll(args: UseTeleprompterScrollArgs) {
  const latest = useRef(args);
  // scroll commands sent and not answered: the server publishes one sync for every command, in order
  const sent = useRef({ lines: [] as number[], at: 0 });
  const dragHold = useRef<DragHold | null>(null);
  // hands the latest values to the frame loop, which runs for as long as the scroller exists
  useEffect(() => {
    latest.current = args;
  });

  // each sync the server publishes answers the oldest scroll, counted per update since several can reach one render
  // a sync from another source answers one too early, which the server's next sync puts right
  useEffect(
    () =>
      runtimeStore.subscribe((state, previous) => {
        if (state.teleprompterSync !== previous.teleprompterSync) sent.current.lines.shift();
      }),
    [],
  );

  const showSentScroll = useCallback((lines: number) => {
    sent.current.lines.push(lines);
    sent.current.at = performance.now();
  }, []);

  const drag = useMemo<TeleprompterDragInput>(
    () => ({
      by: (lines) => {
        if (!dragHold.current) dragHold.current = { row: null, lines: 0, layout: latest.current.layout };
        dragHold.current.lines += lines;
      },
      end: () => {
        dragHold.current = null;
      },
    }),
    [],
  );

  const { scroller, content } = args;

  // the frame loop is the only writer of the scroll position
  useEffect(() => {
    if (!scroller || !content) return;

    let shown: number | null = null;
    let lastTarget = 0;
    // where the loop put the rows, or where the reader left them, which a hand scroll is measured from
    let lastWritten = scroller.scrollTop;
    // where the reader scrolled to, held until the position they moved arrives
    let held: { row: number; sync: TeleprompterSync } | null = null;
    let commit: ReturnType<typeof setTimeout> | undefined;
    let lastFrame = performance.now();

    const commitHeld = () => {
      commit = undefined;
      if (!held) return;
      // the sync which the commit replaces releases the held row
      held.sync = latest.current.sync;
      latest.current.onUserScroll?.(held.row);
    };

    let frame = requestAnimationFrame(function loop(timestamp) {
      const { sync, scriptLayout, isBehind, layout, rowHeight, fallbackRow, onUserScroll } = latest.current;
      const current = onUserScroll ? scroller.scrollTop : 0;

      if (onUserScroll && rowHeight > 0) {
        // a smaller window or fewer rows make the browser clamp the position last written, which nobody scrolled
        const clamped = Math.min(lastWritten, Math.max(0, scroller.scrollHeight - scroller.clientHeight));
        if (Math.abs(current - clamped) > userScrollPx) {
          held = { row: current / rowHeight, sync };
          shown = held.row;
          lastWritten = current;
          clearTimeout(commit);
          commit = setTimeout(commitHeld, userScrollCommitMs);
        }
      }
      // a command while the reader is still scrolling does not release them
      if (held && commit === undefined && held.sync !== sync) held = null;

      const pending = sent.current;
      if (pending.lines.length > 0 && timestamp - pending.at > sentScrollMs) pending.lines = [];
      // the shown rows changed under the finger, so the screen shows the server again until the finger moves
      if (dragHold.current?.layout !== layout) dragHold.current = null;

      // a screen holds its place between an edit and the refetch of the script
      const reading = isBehind
        ? lastTarget
        : rowInShown(sentPositionAt(sync, scriptLayout, pending.lines), scriptLayout, layout);
      const target = held?.row ?? reading ?? fallbackRow ?? lastTarget;
      lastTarget = target;

      const dragged = dragHold.current;
      if (dragged) {
        // the rows stop where the shown script ends, so dragging back from past the end moves at once
        const lastRow = layout.events.at(-1)?.endRow ?? 0;
        dragged.row = Math.min(Math.max((dragged.row ?? shown ?? target) + dragged.lines, 0), lastRow);
        dragged.lines = 0;
        shown = dragged.row;
      } else {
        // a screen which connects late lands straight on the line the others show
        shown = shown === null ? target : easeTowards(shown, target, frameDeltaSeconds(timestamp - lastFrame));
      }
      lastFrame = timestamp;

      const desired = shown * rowHeight;
      if (!onUserScroll) {
        // a screen which only follows moves its rows on the compositor, smoothly between whole pixels
        // rows under a finger move with it, rather than trail it
        const transition = dragged ? 'none' : '';
        if (content.style.transition !== transition) content.style.transition = transition;
        if (desired !== lastWritten) {
          content.style.transform = `translate3d(0, ${-desired}px, 0)`;
          lastWritten = desired;
        }
      } else if (Math.abs(lastWritten - desired) > 0.5 || Math.abs(current - desired) > userScrollPx) {
        // writes when the position moved or the browser clamped it, never to undo a hand scroll too small to count
        scroller.scrollTop = desired;
        lastWritten = scroller.scrollTop;
      }

      frame = requestAnimationFrame(loop);
    });

    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(commit);
      dragHold.current = null;
      content.style.transform = '';
      content.style.transition = '';
    };
  }, [scroller, content]);

  return { showSentScroll, drag };
}

export interface TeleprompterDragInput {
  by: (lines: number) => void;
  end: () => void;
}

/**
 * A controller keeps its rows under a dragging finger, without easing, and holds them there against the server
 * Its answers arrive grouped and late, and would make the rows stutter under the finger
 * Until the finger lifts, playback, other controllers, keys and the wheel do not move the rows, which ease there after
 * The drag's scrolls are shown as sent, so lifting the finger with answers outstanding does not pull the rows back
 */
interface DragHold {
  /** set by the frame loop, from the row shown when the drag started */
  row: number | null;
  /** moved since the last frame */
  lines: number;
  /** the rows the dragged row counts in */
  layout: TeleprompterLayout;
}

function sentPositionAt(sync: TeleprompterSync, scriptLayout: TeleprompterLayout, sentLines: number[]): number {
  const position = syncPositionAt(sync, serverNow());
  if (sentLines.length === 0) return position;
  const lastRow = scriptLayout.events.at(-1)?.endRow ?? 0;
  const ahead = sentLines.reduce((total, lines) => total + lines, 0);
  return Math.min(Math.max(position + ahead, 0), lastRow);
}
