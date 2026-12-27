import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Day, EntryId, Playback, TimeStrategy, TimerType } from 'ontime-types';
import { isPlaybackActive } from 'ontime-utils';
import { MouseEvent, ReactNode, useEffect, useRef } from 'react';
import { IoReorderTwo } from 'react-icons/io5';
import { TbFlagFilled } from 'react-icons/tb';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { useIsEntryCopyTarget } from '../../../common/stores/entryCopyStore';
import { cx, getAccessibleColour } from '../../../common/utils/styleUtils';
import { applyFieldFocus, getClickedField, requestFieldFocus } from '../common/fieldFocus';
import { useTabToTitle } from '../common/useTabToTitle';
import { getSelectionMode, useEventSelection } from '../useEventSelection';
import RundownEventInner from './RundownEventInner';
import RundownIndicators from './RundownIndicators';

import style from './RundownEvent.module.scss';

interface RundownEventProps {
  eventId: EntryId;
  cue: string;
  timeStart: number;
  timeEnd: number;
  duration: number;
  timeStrategy: TimeStrategy;
  linkStart: boolean;
  flag: boolean;
  countToEnd: boolean;
  eventIndex: number;
  timerType: TimerType;
  title: string;
  note: string;
  delay: number;
  automationsEnabled?: boolean;
  colour: string;
  isPast: boolean;
  skip: boolean;
  parent: EntryId | null;
  loaded: boolean;
  isEditMode: boolean;
  showTimeUntil: boolean;
  playback?: Playback;
  isRolling: boolean;
  gap: number;
  isNextDay: boolean;
  dayOffset: Day;
  totalGap: number;
  overlapPush: number;
  isLinkedToLoaded: boolean;
  triggers: number;
  quickAdd?: ReactNode;
  onEdit: (id: EntryId) => void;
  onMenu: (event: MouseEvent<HTMLElement>, id: EntryId) => void;
}

export default function RundownEvent({
  eventId,
  cue,
  timeStart,
  timeEnd,
  duration,
  timeStrategy,
  linkStart,
  flag,
  countToEnd,
  eventIndex,
  timerType,
  title,
  note,
  delay,
  automationsEnabled,
  colour,
  isPast,
  skip = false,
  parent,
  loaded,
  isEditMode,
  showTimeUntil,
  playback,
  isRolling,
  gap,
  isNextDay,
  dayOffset,
  totalGap,
  overlapPush,
  isLinkedToLoaded,
  triggers,
  quickAdd,
  onEdit,
  onMenu,
}: RundownEventProps) {
  'use memo';

  const { selectionStore } = useRundownScope();
  const isSelected = useEventSelection((state) => state.selectedEvents.has(eventId));
  const isOnlySelected = useEventSelection(
    (state) => state.selectedEvents.size === 1 && state.selectedEvents.has(eventId),
  );
  const selectEntry = useEventSelection((state) => state.setSelectedEvents);
  const isCopyTarget = useIsEntryCopyTarget(eventId);
  const isEditing = isEditMode && isOnlySelected;
  const rowRef = useRef<HTMLDivElement | null>(null);

  const {
    isDragging,
    attributes: dragAttributes,
    listeners: dragListeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
  } = useSortable({
    id: eventId,
    data: {
      type: 'event',
      parent,
    },
    animateLayoutChanges: () => false,
    disabled: { draggable: !isEditMode },
  });

  // the click which selected the row, or whoever added it, may ask to type in one of its fields
  useEffect(() => {
    if (isEditing) applyFieldFocus(eventId, rowRef.current);
  }, [isEditing, eventId]);
  // after the effect above, which may have focused a field
  useTabToTitle(rowRef, isEditing);

  const cueColours = colour ? getAccessibleColour(colour) : undefined;
  const rowStyle = {
    zIndex: isDragging ? 2 : undefined,
    opacity: isDragging ? 0.5 : undefined,
    transform: CSS.Translate.toString(transform),
    transition,
    ...(cueColours && { '--cue-bg': cueColours.backgroundColor, '--cue-text': cueColours.color }),
  };

  const handleClick = (event: MouseEvent) => {
    event.stopPropagation();

    const selectMode = getSelectionMode(event);
    const field = getClickedField(event.target);
    if (isEditMode && !isEditing && selectMode === 'click' && field) {
      requestFieldFocus(eventId, field);
    }
    // UI indexes are 1 based
    selectEntry({ id: eventId, index: eventIndex - 1, selectMode });
  };

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    // right-clicking outside the selection targets the clicked event instead
    if (!selectionStore.getState().selectedEvents.has(eventId)) {
      selectEntry({ id: eventId, index: eventIndex - 1, selectMode: 'click' });
    }
    onMenu(event, eventId);
  };

  const isPlaying = playback ? isPlaybackActive(playback) : false;

  return (
    <>
      <RundownIndicators gap={gap} isNextDay={isNextDay} dayOffset={dayOffset} />
      <div
        className={cx([
          style.rundownEvent,
          skip && style.skip,
          isPast && style.past,
          loaded && style.loaded,
          playback && style[playback],
          isSelected && style.selected,
          isCopyTarget && style.copyTarget,
        ])}
        ref={(element) => {
          setNodeRef(element);
          rowRef.current = element;
        }}
        style={rowStyle}
        onClick={handleClick}
        onDoubleClick={() => onEdit(eventId)}
        onContextMenu={handleContextMenu}
        data-testid='rundown-event'
        data-selected={isSelected}
        {...(isPlaying ? { 'data-running': true } : {})}
      >
        <div
          className={style.handle}
          ref={setActivatorNodeRef}
          {...(isEditMode ? { ...dragAttributes, ...dragListeners } : {})}
        >
          <span className={style.index}>{eventIndex}</span>
          <IoReorderTwo className={style.grip} />
          {flag && <TbFlagFilled className={style.flag} role='img' aria-label='Flag' />}
        </div>
        <div className={style.cue} title={cue}>
          {cue}
        </div>
        <RundownEventInner
          eventId={eventId}
          timeStart={timeStart}
          timeEnd={timeEnd}
          duration={duration}
          linkStart={linkStart}
          timeStrategy={timeStrategy}
          countToEnd={countToEnd}
          timerType={timerType}
          title={title}
          note={note}
          delay={delay}
          automationsEnabled={automationsEnabled}
          skip={skip}
          loaded={loaded}
          isEditing={isEditing}
          showTimeUntil={showTimeUntil}
          playback={playback}
          isRolling={isRolling}
          dayOffset={dayOffset}
          isPast={isPast}
          totalGap={totalGap}
          overlapPush={overlapPush}
          isLinkedToLoaded={isLinkedToLoaded}
          triggers={triggers}
        />
        {quickAdd}
      </div>
    </>
  );
}
