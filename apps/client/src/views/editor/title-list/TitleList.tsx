import { EntryId, isOntimeGroup } from 'ontime-types';
import { isPlaybackActive } from 'ontime-utils';
import { MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso';

import ScrollArea from '../../../common/components/scroll-area/ScrollArea';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import useRundown, { useScopedSelectedEventId } from '../../../common/hooks-query/useRundown';
import { useNextFlag, usePlayback } from '../../../common/hooks/useSocket';
import { cx } from '../../../common/utils/styleUtils';
import { useEntryMenu } from '../../../features/rundown/rundown-context-menu/useEntryMenu';
import { useEditEntry } from '../../../features/rundown/useEditEntry';
import { useEditorFollowMode } from '../../../features/rundown/useEditorFollowMode';
import { useEventSelection } from '../../../features/rundown/useEventSelection';
import { AppMode } from '../../../ontimeConfig';
import { getTitles, TitleEntry, TitlePosition } from './titleList.utils';
import TitleListItem from './TitleListItem';

import style from './TitleList.module.scss';

export default function TitleList() {
  const { data: rundown } = useRundown();
  const liveId = useScopedSelectedEventId();
  const titles = useMemo(() => getTitles(rundown, liveId), [rundown, liveId]);

  if (titles.length === 0) {
    return <div className={style.empty}>Titles show here as you add events.</div>;
  }

  return <TitleListContent titles={titles} liveId={liveId} />;
}

interface TitleListContentProps {
  titles: TitleEntry[];
  liveId: EntryId | null;
}

function TitleListContent({ titles, liveId }: TitleListContentProps) {
  'use memo';

  const { editorMode } = useEditorFollowMode();
  const virtuosoRef = useRef<VirtuosoHandle | null>(null);
  // held in state so the list renders once the scroll parent mounts, a ref would leave virtuoso without a parent
  const [scrollParent, setScrollParent] = useState<HTMLDivElement | null>(null);

  const playback = usePlayback();
  const { id: flagId } = useNextFlag();
  const [flagPosition, setFlagPosition] = useState<TitlePosition | null>(null);
  const [firstRendered, setFirstRendered] = useState(0);

  const { selectionStore } = useRundownScope();
  const cursor = useEventSelection((state) => state.cursor);
  const selectedEvents = useEventSelection((state) => state.selectedEvents);
  const selectEvent = useEventSelection((state) => state.setSelectedEvents);
  const selectSingleEntry = useEventSelection((state) => state.setSingleEntrySelection);
  const scrollToEntry = useEventSelection((state) => state.scrollToEntry);
  const editEntry = useEditEntry();
  const openEntryMenu = useEntryMenu();

  const handleSelect = useCallback(
    (entry: TitleEntry) => {
      if (isOntimeGroup(entry)) {
        selectSingleEntry({ id: entry.id });
      } else {
        selectEvent({ id: entry.id, index: entry.eventIndex - 1, selectMode: 'click' });
      }
      scrollToEntry(entry.id);
    },
    [scrollToEntry, selectEvent, selectSingleEntry],
  );

  const handleEdit = useCallback(
    (entry: TitleEntry) => editEntry(entry.id, isOntimeGroup(entry) ? entry.eventIndex : entry.eventIndex - 1),
    [editEntry],
  );

  const handleMenu = useCallback(
    (event: MouseEvent<HTMLElement>, entry: TitleEntry) => {
      // a right click inside the selection acts on all of it
      if (isOntimeGroup(entry) || !selectionStore.getState().selectedEvents.has(entry.id)) handleSelect(entry);
      openEntryMenu(event, entry.id);
    },
    [handleSelect, openEntryMenu, selectionStore],
  );

  const followedRef = useRef<EntryId | null>(null);
  const liveIndex = titles.findIndex((entry) => entry.id === liveId);

  // Run follows the live event, showing what led to it. Returning to Run moves only if it is out of view
  useEffect(() => {
    if (!scrollParent || liveIndex === -1) return;
    const isFirstView = followedRef.current === null;
    if (editorMode !== AppMode.Run && !isFirstView) return;

    if (followedRef.current === liveId) {
      virtuosoRef.current?.scrollIntoView({ index: liveIndex, behavior: 'smooth' });
      return;
    }
    followedRef.current = liveId;
    virtuosoRef.current?.scrollToIndex({
      index: Math.max(0, liveIndex - 3),
      align: 'start',
      behavior: isFirstView ? 'auto' : 'smooth',
    });
  }, [editorMode, liveId, liveIndex, scrollParent]);

  const lastCursorRef = useRef(cursor);
  const cursorIndex = titles.findIndex((entry) => entry.id === cursor);

  // Edit keeps the entry of the cursor in view, and only moves with it
  useEffect(() => {
    if (lastCursorRef.current === cursor) return;
    lastCursorRef.current = cursor;
    if (editorMode !== AppMode.Edit || cursorIndex === -1) return;
    virtuosoRef.current?.scrollIntoView({ index: cursorIndex, behavior: 'smooth' });
  }, [cursor, cursorIndex, editorMode]);

  const nextId =
    liveIndex === -1
      ? null
      : titles.find((entry, index) => index > liveIndex && !isOntimeGroup(entry) && !entry.skip)?.id;
  const flagIndex = isPlaybackActive(playback) ? titles.findIndex((entry) => entry.id === flagId) : -1;
  const flagged = flagIndex === -1 ? undefined : titles[flagIndex];
  // far from the screen the title is not rendered, there the rendered part tells the side
  const flagSide = flagPosition ?? (flagIndex < firstRendered ? 'above' : 'below');

  const renderTitle = (entry: TitleEntry, isPinned = false) => (
    <TitleListItem
      entry={entry}
      playback={playback}
      isLiveGroup={liveIndex !== -1 && titles[liveIndex].groupId === entry.id}
      isNext={entry.id === nextId}
      isSelected={selectedEvents.has(entry.id)}
      isPinned={isPinned}
      positionRoot={entry.id === flagId && !isPinned ? scrollParent : null}
      onPositionChange={setFlagPosition}
      onSelect={handleSelect}
      onEdit={handleEdit}
      onMenu={handleMenu}
    />
  );

  return (
    <div className={style.titles} role='list' aria-label='Titles'>
      <ScrollArea className={style.list} ref={setScrollParent}>
        {scrollParent && (
          <Virtuoso
            ref={virtuosoRef}
            data={titles}
            computeItemKey={(_index, entry) => entry.id}
            itemContent={(_index, entry) => renderTitle(entry)}
            rangeChanged={({ startIndex }) => setFirstRendered(startIndex)}
            increaseViewportBy={{ top: 200, bottom: 200 }}
            customScrollParent={scrollParent}
          />
        )}
      </ScrollArea>
      {flagged && flagSide !== 'inView' && (
        <div className={cx([style.pinned, flagSide === 'above' && style.pinnedTop])}>{renderTitle(flagged, true)}</div>
      )}
    </div>
  );
}
