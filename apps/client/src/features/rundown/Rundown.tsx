import { DndContext, DragOverlay, closestCenter } from '@dnd-kit/core';
import { SortableContext, type SortingStrategy } from '@dnd-kit/sortable';
import { useLongPress } from '@mantine/hooks';
import {
  type EntryId,
  Playback,
  type Rundown as RundownType,
  SupportedEntry,
  isOntimeDelay,
  isOntimeEvent,
  isOntimeGroup,
} from 'ontime-types';
import {
  Fragment,
  type HTMLProps,
  type ReactNode,
  forwardRef,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso';

import FollowButton from '../../common/components/follow-button/FollowButton';
import { useEntryActionsContext } from '../../common/context/EntryActionsContext';
import { useIsActiveRundownScope, useRundownScope } from '../../common/context/RundownScopeContext';
import useAutomationSettings from '../../common/hooks-query/useAutomationSettings';
import { useSetEntryCopy } from '../../common/stores/entryCopyStore';
import { deviceAlt } from '../../common/utils/deviceUtils';
import { RundownMetadataObject, lastMetadataKey } from '../../common/utils/rundownMetadata';
import { cx } from '../../common/utils/styleUtils';
import { getFormatFromSettings } from '../../common/utils/time';
import { AppMode } from '../../ontimeConfig';
import { useEditModal } from '../../views/cuesheet/cuesheet-edit-modal/useEditModal';
import RundownEmpty from './common/RundownEmpty';
import QuickAddButtons from './entry-editor/quick-add-buttons/QuickAddButtons';
import QuickAddInline from './entry-editor/quick-add-cursor/QuickAddInline';
import { useFieldNavigation } from './hooks/useFieldNavigation';
import { useListFollow } from './hooks/useListFollow';
import { useRundownCommands } from './hooks/useRundownCommands';
import { useRundownDnd } from './hooks/useRundownDnd';
import { useRundownKeyboard } from './hooks/useRundownKeyboard';
import { useContextMenuStore } from './rundown-context-menu/RundownContextMenu';
import { useAddEntry } from './rundown-context-menu/useAddEntry';
import { useEntryMenu } from './rundown-context-menu/useEntryMenu';
import { getDelayReach } from './rundown-delay/delay.utils';
import { useDelayDialog } from './rundown-delay/DelayDialog';
import RundownDragPreview from './rundown-drag-preview/RundownDragPreview';
import RundownGroup from './rundown-group/RundownGroup';
import RundownGroupEnd from './rundown-group/RundownGroupEnd';
import { filterVisibleEntries, makeSortableList } from './rundown.utils';
import RundownEntry from './RundownEntry';
import { useCollapsedGroups } from './useCollapsedGroups';
import { useEditEntry } from './useEditEntry';
import { useEditorFollowMode } from './useEditorFollowMode';
import { useEventSelection } from './useEventSelection';

import style from './Rundown.module.scss';

/** for groups without a colour of their own */
const defaultGroupColour = '#9d9d9d';

/** room kept around a revealed row, in pixels */
const revealOffset = 100;

interface RundownProps {
  entries: RundownType['entries'];
  id: RundownType['id'];
  order: RundownType['order'];
  flatOrder: RundownType['flatOrder'];
  rundownMetadata: RundownMetadataObject;
  featureData: {
    playback: Playback;
    selectedEventId: EntryId | null;
    nextEventId: EntryId | null;
  };
  /** values about all of the rundown, shown over the columns of the list */
  summary?: ReactNode;
}

export default function Rundown({
  order,
  flatOrder,
  entries,
  id,
  rundownMetadata,
  featureData,
  summary,
}: RundownProps) {
  // invoke the compiler for the component
  'use memo';

  const { data: automationSettings, status: automationStatus } = useAutomationSettings();
  const automationsEnabled = automationStatus === 'pending' ? undefined : automationSettings.enabledAutomations;
  const [sortableData, setSortableData] = useState<EntryId[]>(() => makeSortableList(order, entries));
  const [metadata, setMetadata] = useState<RundownMetadataObject>(rundownMetadata);

  /**
   * We need to keep a copy of the events we receive to
   * workaround issues with dnd-kit optimistic updates
   */
  useEffect(() => {
    setSortableData(makeSortableList(order, entries));
    setMetadata(rundownMetadata);
  }, [order, entries, rundownMetadata]);

  const { getIsCollapsed, collapseGroup, expandGroup } = useCollapsedGroups(id);

  const entryActions = useEntryActionsContext();
  const isActiveScope = useIsActiveRundownScope();
  const isEditingInModal = useEditModal((state) => state.selectedEntryId !== null);
  const setEntryCopyIds = useSetEntryCopy();

  // cursor
  const { editorMode } = useEditorFollowMode();
  const isEditMode = editorMode === AppMode.Edit;

  const clearSelectedEvents = useEventSelection((state) => state.clearSelectedEvents);
  const cursor = useEventSelection((state) => state.cursor);

  const virtuosoRef = useRef<VirtuosoHandle | null>(null);

  /**
   * Handles logic for collapsing groups
   */
  const handleCollapseGroup = useCallback(
    (collapsed: boolean, groupId: EntryId | undefined) => {
      if (collapsed) {
        collapseGroup(groupId);
      } else {
        expandGroup(groupId);
      }
    },
    [collapseGroup, expandGroup],
  );

  // Commands layer - business logic
  const commands = useRundownCommands({
    entries,
    flatOrder,
    entryActions,
    handleCollapseGroup,
  });

  // DND handlers
  const dnd = useRundownDnd({
    entries,
    sortableData,
    setSortableData,
    getIsCollapsed,
    handleCollapseGroup,
    entryActions,
  });

  // Filter visible data to exclude collapsed items
  // DND-kit (SortableContext) needs the full sortableData for drag calculations
  // Virtuoso only renders visibleData to avoid null items that reserve space
  const visibleData = useMemo(() => {
    return filterVisibleEntries(sortableData, entries, getIsCollapsed);
  }, [sortableData, entries, getIsCollapsed]);

  // a remount, eg: closing the settings, opens the list where it would scroll to, instead of the top
  // Run follows the live event, Edit reveals the cursor
  const [initialTopMostItemIndex] = useState(() => {
    const target = editorMode === AppMode.Run ? (featureData.selectedEventId ?? cursor) : cursor;
    const index = target ? visibleData.indexOf(target) : -1;
    return index === -1 ? 0 : { index, align: 'start' as const, offset: -revealOffset };
  });

  // Reveal targets inside a collapsed group wait for it to expand.
  const prepareReveal = useCallback(
    (entryId: EntryId) => {
      const entry = entries[entryId];
      if (entry && 'parent' in entry && entry.parent && getIsCollapsed(entry.parent)) {
        expandGroup(entry.parent);
        return false;
      }
      return true;
    },
    [entries, getIsCollapsed, expandGroup],
  );

  const { scrollerRef, userScrolled, reveal, resume, followMove } = useListFollow({
    listRef: virtuosoRef,
    ids: visibleData,
    liveId: featureData.selectedEventId,
    isRunMode: editorMode === AppMode.Run,
    offset: revealOffset,
    behavior: 'smooth',
    blockedRef: dnd.isDraggingRef,
    prepare: prepareReveal,
  });

  const liveEntry = featureData.selectedEventId ? entries[featureData.selectedEventId] : undefined;
  const liveParentId = liveEntry && 'parent' in liveEntry ? liveEntry.parent : null;

  // Jump to the current element on demand: the running event in Run mode, the edit cursor otherwise.
  // Scrolls only (no selection change) so jumping to the running event does not hijack the edit cursor.
  const jumpToCurrent = useCallback(() => {
    if (editorMode === AppMode.Run) {
      expandGroup(liveParentId);
      resume();
    } else {
      reveal(cursor);
    }
  }, [editorMode, liveParentId, cursor, expandGroup, resume, reveal]);

  const editEntry = useEditEntry();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { typeInEntry, onFocusCapture, onKeyDownCapture } = useFieldNavigation({ containerRef, entries, flatOrder });
  // the rows are not editable in Run, so a double click opens the entry
  const handleEdit = useCallback(
    (entryId: EntryId) => {
      if (isEditMode) return;
      // a delay is typed in its row in both modes
      if (isOntimeDelay(entries[entryId])) typeInEntry(entryId);
      else editEntry(entryId);
    },
    [isEditMode, editEntry, entries, typeInEntry],
  );

  const { scopeId } = useRundownScope();
  // the dialog closes with its event, which another client may delete
  const isDelaying = useDelayDialog(
    (state) => state.openScopeId === scopeId && isOntimeEvent(entries[state.entryId ?? '']),
  );
  const addEntry = useAddEntry();
  const insertEntry = (type: SupportedEntry, besideId: EntryId | null, above = false) =>
    void addEntry(type, besideId ? { [above ? 'before' : 'after']: besideId } : undefined, null, false);
  const delayFromEntry = (entryId: EntryId | null) => {
    const entry = entryId ? entries[entryId] : undefined;
    if (entry && isOntimeEvent(entry) && !entry.skip) useDelayDialog.getState().onOpen(scopeId, entry.id);
  };

  // Keyboard shortcuts
  useRundownKeyboard({
    // behind the edit modal and the delay dialog, a shortcut would change the rundown out of sight
    enabled: isActiveScope && !isEditingInModal && !isDelaying,
    cursor,
    commands,
    insertEntry,
    delayFromEntry,
    clearSelectedEvents,
    setEntryCopyIds,
    jumpToCurrent,
    followMove,
    editEntry: isEditMode ? typeInEntry : handleEdit,
    typeInTitle: (entryId) => typeInEntry(entryId, 'title'),
  });

  // The selection and, in Run, the live event stay visible when they move into a collapsed group.
  // Both are keyed on the parent, so edits and a group the user collapses do not re-open it.
  const cursorEntry = cursor ? entries[cursor] : undefined;
  const cursorParentId = cursorEntry && 'parent' in cursorEntry ? cursorEntry.parent : null;
  // open the group the selection moved into
  useEffect(() => {
    if (!dnd.isDraggingRef.current) {
      expandGroup(cursorParentId);
    }
  }, [cursorParentId, expandGroup, dnd.isDraggingRef]);

  const isRunMode = editorMode === AppMode.Run;
  // in Run, open the group the live event moved into
  useEffect(() => {
    if (isRunMode && !dnd.isDraggingRef.current) {
      expandGroup(liveParentId);
    }
  }, [isRunMode, liveParentId, expandGroup, dnd.isDraggingRef]);

  // gather presentation options
  const showFollow = isRunMode && Boolean(featureData.selectedEventId) && userScrolled;

  const draggedEntry = dnd.activeId ? entries[dnd.activeId] : undefined;
  const dropTarget = dnd.dropTarget;

  // Extract primitive values from featureData to avoid unnecessary callback recreations
  const playback = featureData?.playback;

  // in its own window and on a phone, there is no list of titles to tell how the show is going
  const isExtracted = window.location.pathname.includes('/rundown');

  const openMenu = useEntryMenu();

  // iOS sends no contextmenu event for a long press, other browsers have opened the menu by then
  const longPress = useLongPress(
    ({ nativeEvent }) => {
      if (!('touches' in nativeEvent) || useContextMenuStore.getState().isOpen || dnd.isDraggingRef.current) return;
      const { clientX, clientY } = nativeEvent.touches[0];
      nativeEvent.target?.dispatchEvent(
        new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY }),
      );
    },
    {
      threshold: 600,
      events: ['touch'],
      cancelOnMove: true,
      // the mouse events which follow a touch would close the menu
      onFinish: ({ nativeEvent }) => nativeEvent.preventDefault(),
    },
  );

  // Virtuoso item renderer
  const itemContent = useCallback(
    (_index: number, entryId: EntryId) => {
      const dropLineBefore = dropTarget?.id === entryId && dropTarget.placement === 'before';
      const dropLineAfter = dropTarget?.id === entryId && dropTarget.placement === 'after';

      // Handle end-group pseudo entries
      const isEndGroup = entryId.startsWith('end-');

      if (isEndGroup) {
        const parentId = entryId.split('end-')[1];
        const parentMetadata = metadata[parentId];
        const groupColour = parentMetadata?.groupColour || defaultGroupColour;

        return (
          <Fragment key={entryId}>
            {dropLineBefore && <div className={style.dropLine} />}
            <div className={style.entry} style={{ '--group-colour': groupColour }}>
              {isEditMode && parentMetadata?.groupEntries === 0 && (
                <QuickAddButtons previousEventId={null} parentGroup={parentId} />
              )}
            </div>
            <div className={style.groupEnd}>
              <RundownGroupEnd id={entryId} colour={groupColour} />
            </div>
            {dropLineAfter && <div className={style.dropLine} />}
          </Fragment>
        );
      }

      const entry = entries[entryId];
      const entryMetadata = metadata[entryId];

      if (!entry || !entryMetadata) {
        return null;
      }

      const hasCursor = entry.id === cursor;
      const parentIdForBefore = entryMetadata.thisId !== entryMetadata.groupId ? entryMetadata.groupId : null;
      const quickAdd = isEditMode && hasCursor && (
        <>
          <QuickAddInline placement='before' referenceEntryId={entry.id} parentGroup={parentIdForBefore} />
          <QuickAddInline placement='after' referenceEntryId={entry.id} parentGroup={entryMetadata.groupId} />
        </>
      );
      // no colour is an empty string, no group is undefined
      const groupColour = entryMetadata.groupColour === '' ? defaultGroupColour : entryMetadata.groupColour;

      return (
        <Fragment key={entry.id}>
          {dropLineBefore && <div className={style.dropLine} />}
          {isOntimeGroup(entry) ? (
            <div className={style.group} data-entry-id={entry.id}>
              <RundownGroup
                data={entry}
                colour={groupColour ?? defaultGroupColour}
                hasCursor={hasCursor}
                collapsed={getIsCollapsed(entry.id)}
                isEditMode={isEditMode}
                quickAdd={quickAdd}
                onCollapse={handleCollapseGroup}
                onEdit={handleEdit}
                onMenu={openMenu}
              />
            </div>
          ) : (
            <div
              className={style.entry}
              data-entry-id={entry.id}
              data-testid={`entry-${entryMetadata.eventIndex}`}
              style={groupColour ? { '--group-colour': groupColour } : undefined}
            >
              <RundownEntry
                type={entry.type}
                isPast={entryMetadata.isPast}
                eventIndex={entryMetadata.eventIndex}
                data={entry}
                automationsEnabled={automationsEnabled}
                loaded={entryMetadata.isLoaded}
                hasCursor={hasCursor}
                isEditMode={isEditMode}
                showTimeUntil={isExtracted}
                isNextDay={entryMetadata.isNextDay}
                playback={entryMetadata.isLoaded ? playback : undefined}
                isRolling={playback === Playback.Roll}
                totalGap={entryMetadata.totalGap}
                overlapPush={entryMetadata.overlapPush}
                isLinkedToLoaded={entryMetadata.isLinkedToLoaded}
                delayReach={isOntimeDelay(entry) ? getDelayReach(entry, entries, flatOrder) : undefined}
                quickAdd={quickAdd}
                onEdit={handleEdit}
                onMenu={openMenu}
              />
            </div>
          )}
          {dropLineAfter && <div className={style.dropLine} />}
        </Fragment>
      );
    },
    [
      entries,
      flatOrder,
      metadata,
      getIsCollapsed,
      isEditMode,
      isExtracted,
      cursor,
      playback,
      handleCollapseGroup,
      handleEdit,
      openMenu,
      automationsEnabled,
      dropTarget,
    ],
  );

  if (sortableData.length < 1) {
    return <RundownEmpty isEditMode={isEditMode} />;
  }

  return (
    <div
      ref={containerRef}
      className={style.rundownContainer}
      data-testid='rundown'
      onFocusCapture={onFocusCapture}
      // in Run only delays take typing, there are no fields to move to
      onKeyDownCapture={isEditMode ? onKeyDownCapture : undefined}
      {...longPress}
    >
      <div className={style.scrollX}>
        <div
          className={cx([
            style.table,
            getFormatFromSettings() === '12' && style.twelveHour,
            isExtracted && style.timeUntil,
          ])}
        >
          {summary && <div className={style.heading}>{summary}</div>}
          <DndContext
            onDragEnd={dnd.handleOnDragEnd}
            onDragStart={dnd.handleOnDragStart}
            onDragCancel={dnd.handleOnDragCancel}
            onDragOver={dnd.handleOnDragOver}
            sensors={dnd.sensors}
            collisionDetection={closestCenter}
          >
            <SortableContext items={sortableData} strategy={noSortingStrategy}>
              <Virtuoso
                ref={virtuosoRef}
                scrollerRef={scrollerRef}
                data={visibleData}
                initialTopMostItemIndex={initialTopMostItemIndex}
                computeItemKey={(_index, entryId) => entryId}
                itemContent={itemContent}
                increaseViewportBy={{ top: 200, bottom: 400 }}
                className={style.scroller}
                components={{
                  Header: VirtuosoHeader,
                  Footer: () => (
                    <>
                      <div className={cx([style.lastButtons, !isEditMode && style.hidden])}>
                        <QuickAddButtons
                          previousEventId={metadata[lastMetadataKey]?.groupId ?? metadata[lastMetadataKey]?.thisId}
                          parentGroup={null}
                        />
                      </div>
                      <div className={style.spacer} />
                    </>
                  ),
                  List: VirtuosoListComponent,
                }}
              />
            </SortableContext>
            {/* Portal the overlay so it survives virtualization and layout clipping. */}
            {createPortal(
              <DragOverlay dropAnimation={null}>
                {draggedEntry && (
                  <RundownDragPreview
                    entry={draggedEntry}
                    eventIndex={isOntimeEvent(draggedEntry) ? metadata[draggedEntry.id]?.eventIndex : undefined}
                    isValidDrop={dnd.isValidDrop}
                  />
                )}
              </DragOverlay>,
              document.body,
            )}
          </DndContext>
        </div>
      </div>
      <FollowButton
        isVisible={showFollow}
        onClickHandler={jumpToCurrent}
        placement='panel'
        tooltip={`Follow running event (${deviceAlt}+L)`}
      />
    </div>
  );
}

// Keep entries static; the overlay and drop line indicate the destination.
const noSortingStrategy: SortingStrategy = () => null;

// Virtuoso components - extracted to prevent recreation on every render
const VirtuosoHeader = () => <div className={style.topSpace} />;

const VirtuosoListComponent = forwardRef<HTMLDivElement, HTMLProps<HTMLDivElement>>(({ children, ...props }, ref) => (
  <div ref={ref} {...props} className={style.list}>
    {children}
  </div>
));
VirtuosoListComponent.displayName = 'VirtuosoListComponent';
