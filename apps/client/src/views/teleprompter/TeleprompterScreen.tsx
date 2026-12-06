import type {
  EntryId,
  TeleprompterLine,
  TeleprompterScriptEvent,
  TeleprompterStop,
  TeleprompterSync,
} from 'ontime-types';
import { makeTeleprompterLayout, type TeleprompterLayout } from 'ontime-utils';
import { type CSSProperties, memo, type PropsWithChildren, useMemo, useRef, useState } from 'react';

import { cx } from '../../common/utils/styleUtils';
import type { TeleprompterViewCommand } from './teleprompter.keymap';
import type { TeleprompterOptions } from './teleprompter.options';
import { useFitText } from './useFitText';
import { useFollowScroll } from './useFollowScroll';
import { useTeleprompterInput } from './useTeleprompterInput';
import { useUserScroll } from './useUserScroll';

interface TeleprompterScreenProps {
  events: TeleprompterScriptEvent[];
  charsPerLine: number;
  sync: TeleprompterSync;
  /** now, on the clock the sync is timed against */
  clock: () => number;
  scriptLayout: TeleprompterLayout;
  /** the sync refers to a script the screen has not received yet, so the screen holds its place */
  isBehind: boolean;
  ended: TeleprompterStop | null;
  options: TeleprompterOptions;
  loadedEventId: EntryId | null;
  /** where to rest while the position is outside the rows shown */
  fallbackRow?: number;
  onCommand?: (command: TeleprompterViewCommand) => void;
}

export default function TeleprompterScreen({
  events,
  charsPerLine,
  sync,
  clock,
  scriptLayout,
  isBehind,
  ended,
  options,
  loadedEventId,
  fallbackRow,
  onCommand,
  children,
}: PropsWithChildren<TeleprompterScreenProps>) {
  const [screen, setScreen] = useState<HTMLDivElement | null>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const [rows, setRows] = useState<HTMLDivElement | null>(null);
  // playback pauses while the user scrolls, and plays again once they let go, if the scroll paused it
  const pausedByScroll = useRef(false);

  const layout = useMemo(
    () => (options.onlyLoaded ? makeTeleprompterLayout(events) : scriptLayout),
    [events, options.onlyLoaded, scriptLayout],
  );
  const lines = useMemo(() => events.flatMap((event) => event.lines), [events]);

  const fontSize = useFitText(content, lines, charsPerLine, options.textWidth);
  const rowHeight = fontSize * options.lineHeight;

  // a screen with commands, a controller or an independent screen, can be scrolled by its user
  const canScroll = Boolean(onCommand);
  const position = { sync, clock, scriptLayout, isBehind, layout, fallbackRow };
  // only one of the scroll hooks runs, the other has no element to move
  const { control } = useUserScroll({
    ...position,
    content: canScroll ? content : null,
    rows,
    rowHeight,
    onScrollStart: () => {
      if (sync.playback !== 'play') return;
      pausedByScroll.current = true;
      onCommand?.({ type: 'pause' });
    },
    onScrollEnd: () => {
      if (!pausedByScroll.current) return;
      pausedByScroll.current = false;
      onCommand?.({ type: 'play' });
    },
  });
  useFollowScroll({ ...position, content: canScroll ? null : content, rows, rowHeight });
  useTeleprompterInput({ screen, onCommand, control, rowHeight });

  const screenStyles = {
    '--tp-font-size': `${fontSize}px`,
    '--tp-row-height': `${rowHeight}px`,
    '--tp-text-width': `${options.textWidth}%`,
    '--tp-reading-line': options.readingLinePos,
  } as CSSProperties;

  return (
    <div
      className={cx(['teleprompter__screen', options.hideHeadings && 'teleprompter__screen--hide-headings'])}
      style={screenStyles}
      ref={setScreen}
    >
      <div
        className={cx(['teleprompter__scroller', canScroll && 'teleprompter__scroller--draggable'])}
        data-testid='teleprompter-scroller'
      >
        <div className='teleprompter__content' ref={setContent}>
          {/* rows wait for the text size, so the script is laid out once */}
          {/* content-visibility: auto keeps the last drawn height of an event out of view, which a new row height
              would make wrong and move every row below it off the position, so new rows replace them */}
          <div className='teleprompter__rows' ref={setRows}>
            {fontSize > 0 && <ScriptRows key={rowHeight} events={events} loadedEventId={loadedEventId} />}
          </div>
        </div>
      </div>

      <div className='teleprompter__dim' />
      {(!options.hideReadingLine || ended) && (
        <div
          className={cx(['teleprompter__reading-line', ended && 'teleprompter__reading-line--stopped'])}
          data-testid='teleprompter-reading-line'
        >
          {!options.hideReadingLine && <span className='teleprompter__reading-marker' />}
          {ended && <span className='teleprompter__end' data-testid='teleprompter-end' />}
        </div>
      )}
      {children}
    </div>
  );
}

const ScriptRows = memo(function ScriptRows({
  events,
  loadedEventId,
}: {
  events: TeleprompterScriptEvent[];
  loadedEventId: EntryId | null;
}) {
  return events.map((event) => (
    // the browser skips the layout of events out of view
    <div key={event.id} className='teleprompter__event' style={{ '--tp-rows': event.lines.length } as CSSProperties}>
      {event.lines.map((line, index) => (
        <div
          // oxlint-disable-next-line react/no-array-index-key - rows are positional, a line has no identity of its own
          key={index}
          className={`teleprompter__row teleprompter__row--${line.kind}`}
          data-loaded={event.id === loadedEventId || undefined}
        >
          {getLineText(line)}
        </div>
      ))}
    </div>
  ));
});

function getLineText(line: TeleprompterLine): string {
  switch (line.kind) {
    case 'text':
      return ' '.repeat(line.indent ?? 0) + line.text;
    case 'blank':
      return '';
    case 'heading':
      return line.text;
  }
}
