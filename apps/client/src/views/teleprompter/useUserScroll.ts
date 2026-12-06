import type { TeleprompterLayout } from 'ontime-utils';
import { useEffect, useMemo, useRef } from 'react';

import type { TeleprompterPosition } from './teleprompter.utils';
import { useFollowScroll } from './useFollowScroll';

interface UseUserScrollArgs extends TeleprompterPosition {
  /** null while the user of the screen cannot scroll it */
  content: HTMLElement | null;
  /** the rows inside the content, which a command offsets for the transition to ease */
  rows: HTMLElement | null;
  rowHeight: number;
}

/**
 * A screen with a user, a controller or an independent screen, follows its playback except while the user scrolls it
 * @returns control, which lets the user scroll the rows freely, see ControlHold
 */
export function useUserScroll(args: UseUserScrollArgs) {
  const controlHold = useRef<ControlHold | null>(null);
  const layoutRef = useRef(args.layout);
  useEffect(() => {
    layoutRef.current = args.layout;
  });

  const control = useMemo<TeleprompterControlInput>(
    () => ({
      by: (lines) => {
        if (!controlHold.current) controlHold.current = { row: null, lines: 0, layout: layoutRef.current };
        controlHold.current.lines += lines;
      },
      end: () => {
        controlHold.current = null;
      },
    }),
    [],
  );

  const { content, layout } = args;
  // new rows to move start without a hold
  useEffect(
    () => () => {
      controlHold.current = null;
    },
    [content],
  );

  const readControl = (shown: number): number | null => {
    const hold = controlHold.current;
    if (!hold) return null;
    // the shown rows changed under the user, so the screen shows its position again until they move it
    if (hold.layout !== layout) {
      controlHold.current = null;
      return null;
    }
    // the rows stop where the shown script ends, so scrolling back from past the end moves at once
    const lastRow = layout.events.at(-1)?.endRow ?? 0;
    hold.row = Math.min(Math.max((hold.row ?? shown) + hold.lines, 0), lastRow);
    hold.lines = 0;
    return hold.row;
  };

  useFollowScroll({ ...args, readHold: readControl });

  return { control };
}

export interface TeleprompterControlInput {
  by: (lines: number) => void;
  end: () => void;
}

/**
 * While the user scrolls the screen, by finger or wheel, its rows go where they move them and ignore the playback
 * A controller's answers arrive grouped and late, and would make the rows stutter under the user
 * Until the user lets go, playback, other controllers and keys do not move the rows
 */
interface ControlHold {
  /** set by the frame loop, from the row shown when the user took control */
  row: number | null;
  /** moved since the last frame */
  lines: number;
  /** the rows the held row counts in */
  layout: TeleprompterLayout;
}
