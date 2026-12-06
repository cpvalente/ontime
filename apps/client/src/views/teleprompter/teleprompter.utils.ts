import type { ApiAction, EntryId, TeleprompterScriptEvent, TeleprompterSync } from 'ontime-types';
import { eventAtRow, syncPositionAt, type TeleprompterLayout } from 'ontime-utils';

import type { TeleprompterViewCommand } from './teleprompter.keymap';

type TeleprompterPayload = Extract<ApiAction, { tag: 'teleprompter' }>['payload'];

/** Flip Screen in the navigation menu is a rotation, which the view composes with its own mirror flips */
export function composeFlip(flipH: boolean, flipV: boolean, isMirrored: boolean): { flipH: boolean; flipV: boolean } {
  return { flipH: flipH !== isMirrored, flipV: flipV !== isMirrored };
}

export type LoadedEventScript = { events: TeleprompterScriptEvent[] } | { waiting: 'nothing-loaded' | 'no-script' };

export function filterToLoadedEvent(
  events: TeleprompterScriptEvent[],
  loadedEventId: EntryId | null,
): LoadedEventScript {
  if (!loadedEventId) return { waiting: 'nothing-loaded' };
  const event = events.find((candidate) => candidate.id === loadedEventId);
  return event ? { events: [event] } : { waiting: 'no-script' };
}

/** The same place in another layout of the script, null when that layout leaves out its event */
export function rowInLayout(row: number, from: TeleprompterLayout, to: TeleprompterLayout): number | null {
  const event = eventAtRow(from, row);
  const target = event ? to.events.find((candidate) => candidate.id === event.id) : undefined;
  if (!event || !target) return null;
  return row - event.firstRow + target.firstRow;
}

export interface TeleprompterPosition {
  sync: TeleprompterSync;
  /** now, on the clock the sync is timed against: the server's for the shared playback, the browser's for a view on its own */
  clock: () => number;
  scriptLayout: TeleprompterLayout;
  /** the sync refers to a script the screen has not received yet, so the screen holds its place */
  isBehind: boolean;
  /** the rows shown, which are fewer than the script's when the screen shows only the loaded event */
  layout: TeleprompterLayout;
  /** where to rest while the position is outside the rows shown */
  fallbackRow?: number;
}

/** The row of the shown rows to put at the reading line, which stays where it is when there is none */
export function positionInShown(position: TeleprompterPosition, shown: number): number {
  const { sync, clock, scriptLayout, isBehind, layout, fallbackRow } = position;
  if (isBehind) return shown;
  return rowInLayout(syncPositionAt(sync, clock()), scriptLayout, layout) ?? fallbackRow ?? shown;
}

const scrollInterval = 50;

/**
 * Groups scrolling into one command per interval, so a fast spin does not flood the server
 * The first move is sent straight away, so a single step does not wait
 */
export function createScrollBatcher(send: (lines: number) => void, interval = scrollInterval) {
  let pending = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    timer = null;
    if (pending === 0) return;
    const lines = pending;
    pending = 0;
    send(lines);
    timer = setTimeout(flush, interval);
  };

  return {
    add(lines: number) {
      if (timer) {
        pending += lines;
        return;
      }
      send(lines);
      timer = setTimeout(flush, interval);
    },
    /** sends what is waiting now, rather than at the end of the interval */
    flush() {
      if (timer) clearTimeout(timer);
      flush();
    },
    dispose() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = 0;
    },
  };
}

const wheelDeltaLine = 1;
const wheelDeltaPage = 2;

export function wheelToLines(deltaY: number, deltaMode: number, rowHeight: number, screenLines: number): number {
  if (deltaMode === wheelDeltaLine) return deltaY;
  if (deltaMode === wheelDeltaPage) return deltaY * screenLines;
  return rowHeight > 0 ? deltaY / rowHeight : 0;
}

export function linesPerScreen(screenHeight: number, rowHeight: number): number {
  if (rowHeight <= 0) return 1;
  return Math.max(1, Math.floor((screenHeight / rowHeight) * 0.85));
}

export function toTeleprompterPayload(command: TeleprompterViewCommand): TeleprompterPayload {
  switch (command.type) {
    case 'speed':
      return { speed: command.value };
    case 'speedBy':
      return { speedBy: command.value };
    case 'scroll':
      return { scroll: command.lines };
    case 'mode':
      return { mode: command.mode };
    case 'goto':
      return { goto: command.target };
    case 'blackout':
      return { blackout: command.blackout };
    default:
      return command.type;
  }
}

/**
 * Moves the rows back to where they were before the content moved, for the transition in the styles to ease them to rest
 * A command while the rows are still easing continues from where they are
 */
export function generateCssTransition(rows: HTMLElement, movedPx: number) {
  const from = movedPx + currentOffset(rows);
  // the offset itself is placed at once, a transition here would ease it in and leave nothing to ease out
  rows.style.transition = 'none';
  rows.style.transform = `translate3d(0, ${from}px, 0)`;
  // commits the offset, so removing it transitions rather than replace it
  rows.getBoundingClientRect();
  rows.style.transition = '';
  rows.style.transform = '';
}

function currentOffset(element: HTMLElement): number {
  const transform = getComputedStyle(element).transform;
  if (!transform || transform === 'none') return 0;
  return new DOMMatrixReadOnly(transform).m42;
}
