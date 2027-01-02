import { EntryId, SupportedEntry } from 'ontime-types';
import { MouseEvent, ReactNode } from 'react';
import { IoReorderTwo } from 'react-icons/io5';

import { useIsEntryCopyTarget } from '../../../common/stores/entryCopyStore';
import { cx } from '../../../common/utils/styleUtils';
import RowText from '../common/RowText';
import { useSingleSelectRow } from '../common/useRundownRow';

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

  const isCopyTarget = useIsEntryCopyTarget(entryId);
  const { isEditing, setNodeRef, setHandleRef, handleProps, dragStyle, handleClick, handleContextMenu } =
    useSingleSelectRow({
      id: entryId,
      type: SupportedEntry.Milestone,
      isEditMode,
      canType: isEditMode,
      isOnlySelected: hasCursor,
      onMenu,
    });

  return (
    <div
      className={cx([style.milestone, hasCursor && style.selected, isCopyTarget && style.copyTarget])}
      ref={setNodeRef}
      onClick={handleClick}
      onDoubleClick={() => onEdit(entryId)}
      onContextMenu={handleContextMenu}
      style={{ ...dragStyle, ...(colour ? { '--milestone': colour } : {}) }}
      data-testid='rundown-milestone'
    >
      <div className={style.handle} ref={setHandleRef} {...handleProps}>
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
