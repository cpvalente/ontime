import { EntryId, OntimeEvent, Playback, RuntimeStore, TimerPhase, isOntimeGroup } from 'ontime-types';
import { MILLIS_PER_MINUTE, MILLIS_PER_SECOND, getEventVariance, isPlaybackActive, millisToString } from 'ontime-utils';
import { MouseEvent, memo, useLayoutEffect, useRef } from 'react';
import { TbFlagFilled } from 'react-icons/tb';

import useReport from '../../../common/hooks-query/useReport';
import { useRuntimeStore } from '../../../common/stores/runtime';
import { getOffsetText } from '../../../common/utils/offset';
import { ExtendedEntry } from '../../../common/utils/rundownMetadata';
import { formatDuration, formatTime, normaliseWallClock, useTimeUntilExpectedStart } from '../../../common/utils/time';
import { getTitlePosition, TitleEntry, TitlePosition } from './titleList.utils';

import style from './TitleListItem.module.scss';

interface TitleListItemProps {
  entry: TitleEntry;
  playback: Playback;
  isLiveGroup: boolean;
  isNext: boolean;
  isSelected: boolean;
  /** the next flag, kept at the edge of the list while its own title is out of view */
  isPinned: boolean;
  /** set on the title whose position the list needs to know */
  positionRoot: HTMLElement | null;
  /** null once the title is not rendered, or not tracked */
  onPositionChange: (position: TitlePosition | null) => void;
  onSelect: (id: EntryId) => void;
  onEdit: (id: EntryId) => void;
  onMenu: (event: MouseEvent<HTMLElement>, entry: TitleEntry) => void;
}

export default memo(TitleListItem);
function TitleListItem({
  entry,
  playback,
  isLiveGroup,
  isNext,
  isSelected,
  isPinned,
  positionRoot,
  onPositionChange,
  onSelect,
  onEdit,
  onMenu,
}: TitleListItemProps) {
  const itemRef = useRef<HTMLDivElement>(null);

  // tells the list whether this title is on screen, or on which side it left
  useLayoutEffect(() => {
    const item = itemRef.current;
    if (!positionRoot || !item) return;
    const report = () =>
      onPositionChange(getTitlePosition(item.getBoundingClientRect(), positionRoot.getBoundingClientRect()));
    // the observer reports after a paint, by then the pinned title would have flashed
    report();

    // a jump can take the title from one side to the other, which the observer does not see
    positionRoot.addEventListener('scroll', report, { passive: true });
    // the title can also move without a scroll, eg: when the list changes
    const observer = new IntersectionObserver(report, { root: positionRoot, threshold: 0.9 });
    observer.observe(item);
    return () => {
      positionRoot.removeEventListener('scroll', report);
      observer.disconnect();
      onPositionChange(null);
    };
  }, [onPositionChange, positionRoot]);

  const isGroup = isOntimeGroup(entry);
  const isActive = isPlaybackActive(playback);

  const state = (() => {
    if (isGroup) return 'group';
    if (entry.isLoaded) return isActive ? (playback === Playback.Roll ? 'roll' : 'live') : 'loaded';
    if (entry.isPast) return 'past';
    return isNext ? 'next' : 'default';
  })();

  return (
    <div className={style.slot} data-apart={(entry.isApart && !isPinned) || undefined}>
      <div
        ref={itemRef}
        role='listitem'
        className={style.item}
        style={{ borderColor: entry.groupColour || 'transparent' }}
        data-state={state}
        data-selected={isSelected || undefined}
        data-skipped={(!isGroup && entry.skip) || undefined}
        onClick={() => onSelect(entry.id)}
        onDoubleClick={() => onEdit(entry.id)}
        onContextMenu={(event) => onMenu(event, entry)}
      >
        <span className={style.flag}>{!isGroup && entry.flag && <TbFlagFilled aria-label='Flagged' />}</span>
        <span className={style.title} title={entry.title}>
          {entry.title || 'Untitled'}
        </span>
        {isGroup
          ? isLiveGroup && isActive && <GroupEnd />
          : !entry.skip && (
              <span className={style.info}>
                <EventInfo entry={entry} isActive={isActive} />
              </span>
            )}
      </div>
    </div>
  );
}

const selectGroupEnd = (state: RuntimeStore) =>
  state.timer.phase === TimerPhase.Pending ? null : state.offset.expectedGroupEnd;

function GroupEnd() {
  const expectedEnd = useRuntimeStore(selectGroupEnd);
  if (expectedEnd === null) return null;

  return (
    <span className={style.info} title='Expected end of the group'>
      ends {formatTime(normaliseWallClock(expectedEnd), { format12: 'hh:mm a', format24: 'HH:mm' })}
    </span>
  );
}

interface EventInfoProps {
  entry: ExtendedEntry<OntimeEvent>;
  isActive: boolean;
}

/** How a finished event did, or how long until the next ones */
function EventInfo({ entry, isActive }: EventInfoProps) {
  if (entry.isLoaded) return isActive ? <LiveWord /> : <span>Loaded</span>;
  if (!isActive || entry.isPast) return <EventReport id={entry.id} />;
  return <TimeUntil entry={entry} />;
}

const selectIsWaiting = (state: RuntimeStore) => state.timer.phase === TimerPhase.Pending;

function LiveWord() {
  // roll loads the next event before its start
  const isWaiting = useRuntimeStore(selectIsWaiting);
  return <span>{isWaiting ? 'Waiting' : 'Live'}</span>;
}

function EventReport({ id }: { id: string }) {
  const { data } = useReport();
  // compares with the schedule recorded when the event ran, so later edits do not change it
  const { status, delta } = getEventVariance(data[id]);

  if (status === 'not-run') return null;
  if (status === 'ontime') return <span title='Finished on time'>0:00</span>;

  return (
    <span data-report={status} title={`Ran ${status} time by ${millisToString(Math.abs(delta))}`}>
      {getOffsetText(delta)}
    </span>
  );
}

function TimeUntil({ entry }: { entry: ExtendedEntry<OntimeEvent> }) {
  const { timeStart, delay, dayOffset, totalGap, overlapPush, isLinkedToLoaded } = entry;
  const timeUntil = useTimeUntilExpectedStart(
    { timeStart, delay, dayOffset },
    { totalGap, overlapPush, isLinkedToLoaded },
  );

  if (timeUntil < MILLIS_PER_SECOND) return <span className={style.due}>Due</span>;
  return <span title='Expected time until start'>{formatDuration(timeUntil, timeUntil > 2 * MILLIS_PER_MINUTE)}</span>;
}
