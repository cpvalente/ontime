import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EntryId } from 'ontime-types';
import { MouseEvent, ReactNode, useEffect, useRef } from 'react';
import { IoReorderTwo } from 'react-icons/io5';

import { useIsEntryCopyTarget } from '../../../common/stores/entryCopyStore';
import { cx } from '../../../common/utils/styleUtils';
import { applyFieldFocus, getClickedField, requestFieldFocus } from '../common/fieldFocus';
import RowText from '../common/RowText';
import { useTabToTitle } from '../common/useTabToTitle';
import { useEventSelection } from '../useEventSelection';

import style from './RundownMilestone.module.scss';

interface RundownMilestoneProps {
  colour: string;
  cue: string;
  entryId: EntryId;
  hasCursor: boolean;
  isEditMode: boolean;
  title: string;
  quickAdd?: ReactNode;
  onEdit: (id: EntryId) => void;
  onMenu: (event: MouseEvent<HTMLElement>, id: EntryId) => void;
}

export default function RundownMilestone({
  colour,
  cue,
  entryId,
  hasCursor,
  isEditMode,
  title,
  quickAdd,
  onEdit,
  onMenu,
}: RundownMilestoneProps) {
  'use memo';

  const selectSingleEntry = useEventSelection((state) => state.setSingleEntrySelection);
  const isCopyTarget = useIsEntryCopyTarget(entryId);
  const isEditing = isEditMode && hasCursor;
  const rowRef = useRef<HTMLDivElement | null>(null);

  const {
    attributes: dragAttributes,
    listeners: dragListeners,
    setNodeRef,
    setActivatorNodeRef,
    isDragging,
    transform,
    transition,
  } = useSortable({
    id: entryId,
    data: {
      type: 'milestone',
    },
    animateLayoutChanges: () => false,
    disabled: { draggable: !isEditMode },
  });

  // the click which selected the milestone, or whoever added it, may ask to type in one of its fields
  useEffect(() => {
    if (isEditing) applyFieldFocus(entryId, rowRef.current);
  }, [isEditing, entryId]);
  // after the effect above, which may have focused a field
  useTabToTitle(rowRef, isEditing);

  const handleClick = (event: MouseEvent) => {
    event.stopPropagation();
    const field = getClickedField(event.target);
    if (isEditMode && !isEditing && field) requestFieldFocus(entryId, field);
    selectSingleEntry({ id: entryId });
  };

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    // the menu acts on this entry alone, so the selection should show that
    selectSingleEntry({ id: entryId });
    onMenu(event, entryId);
  };

  const rowStyle = {
    zIndex: isDragging ? 2 : undefined,
    opacity: isDragging ? 0.5 : undefined,
    transform: CSS.Translate.toString(transform),
    transition,
    ...(colour ? { '--milestone': colour } : {}),
  };

  return (
    <div
      className={cx([style.milestone, hasCursor && style.selected, isCopyTarget && style.copyTarget])}
      ref={(element) => {
        setNodeRef(element);
        rowRef.current = element;
      }}
      onClick={handleClick}
      onDoubleClick={() => onEdit(entryId)}
      onContextMenu={handleContextMenu}
      style={rowStyle}
      data-testid='rundown-milestone'
    >
      <div
        className={style.handle}
        ref={setActivatorNodeRef}
        {...(isEditMode ? { ...dragAttributes, ...dragListeners } : {})}
      >
        <span className={style.index} />
        <IoReorderTwo className={style.grip} />
      </div>
      <div className={style.texts}>
        <div className={style.cue}>
          <RowText
            entryId={entryId}
            field='cue'
            value={cue}
            emptyLabel='Milestone'
            placeholder='Cue'
            isEditing={isEditing}
          />
        </div>
        <div className={style.title}>
          <RowText
            entryId={entryId}
            field='title'
            value={title}
            emptyLabel='Untitled'
            placeholder='Title'
            isEditing={isEditing}
          />
        </div>
      </div>
      {quickAdd}
    </div>
  );
}
