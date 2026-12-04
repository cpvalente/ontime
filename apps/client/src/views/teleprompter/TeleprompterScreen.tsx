import type {
  EntryId,
  TeleprompterAnchor,
  TeleprompterLine,
  TeleprompterScriptEvent,
  TeleprompterStop,
  TeleprompterSync,
} from 'ontime-types';
import { anchorAtRow, makeTeleprompterLayout, type TeleprompterLayout } from 'ontime-utils';
import { type CSSProperties, memo, type PropsWithChildren, useMemo, useState } from 'react';

import { cx } from '../../common/utils/styleUtils';
import type { TeleprompterViewCommand } from './teleprompter.keymap';
import type { TeleprompterOptions } from './teleprompter.options';
import { useFitText } from './useFitText';
import { useTeleprompterInput } from './useTeleprompterInput';
import { useTeleprompterScroll } from './useTeleprompterScroll';

interface TeleprompterScreenProps {
  events: TeleprompterScriptEvent[];
  charsPerLine: number;
  sync: TeleprompterSync;
  scriptLayout: TeleprompterLayout;
  /** the sync refers to a script the screen has not received yet, so the screen holds its place */
  isBehind: boolean;
  ended: TeleprompterStop | null;
  options: TeleprompterOptions;
  loadedEventId: EntryId | null;
  /** where to rest while the position is outside the rows shown */
  fallbackRow?: number;
  onCommand?: (command: TeleprompterViewCommand) => void;
  onUserScroll?: (anchor: TeleprompterAnchor) => void;
}

export default function TeleprompterScreen({
  events,
  charsPerLine,
  sync,
  scriptLayout,
  isBehind,
  ended,
  options,
  loadedEventId,
  fallbackRow,
  onCommand,
  onUserScroll,
  children,
}: PropsWithChildren<TeleprompterScreenProps>) {
  const [screen, setScreen] = useState<HTMLDivElement | null>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);

  const layout = useMemo(
    () => (options.onlyLoaded ? makeTeleprompterLayout(events) : scriptLayout),
    [events, options.onlyLoaded, scriptLayout],
  );
  const lines = useMemo(() => events.flatMap((event) => event.lines), [events]);

  const fontSize = useFitText(content, lines, charsPerLine, options.textWidth);
  const rowHeight = fontSize * options.lineHeight;

  const handleUserScroll = onUserScroll
    ? (row: number) => {
        const anchor = anchorAtRow(layout, row);
        if (anchor) onUserScroll(anchor);
      }
    : undefined;
  const { showSentScroll, drag } = useTeleprompterScroll({
    scroller,
    content,
    sync,
    scriptLayout,
    isBehind,
    layout,
    rowHeight,
    fallbackRow,
    onUserScroll: handleUserScroll,
  });
  const isController = Boolean(onCommand) && !onUserScroll;
  // a controller shows its scrolls straight away, rather than wait for the server to send them back
  const handleCommand =
    onCommand && isController
      ? (command: TeleprompterViewCommand) => {
          if (command.type === 'scroll') showSentScroll(command.lines);
          onCommand(command);
        }
      : onCommand;
  useTeleprompterInput({ screen, onCommand: handleCommand, drag, rowHeight, wheel: !onUserScroll });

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
        className={cx([
          'teleprompter__scroller',
          onUserScroll && 'teleprompter__scroller--by-hand',
          isController && 'teleprompter__scroller--draggable',
        ])}
        data-testid='teleprompter-scroller'
        ref={setScroller}
      >
        <div className='teleprompter__content' ref={setContent}>
          {/* rows wait for the text size, so the script is laid out once */}
          {/* content-visibility: auto keeps the last drawn height of an event out of view, which a new row height
              would make wrong and move every row below it off the position, so new rows replace them */}
          {fontSize > 0 && <ScriptRows key={rowHeight} events={events} loadedEventId={loadedEventId} />}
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
