import { EntryId, MaybeNumber, OntimeGroup, SupportedEntry } from 'ontime-types';
import { MILLIS_PER_MINUTE } from 'ontime-utils';
import { MouseEvent, ReactNode } from 'react';
import { IoChevronDown, IoChevronForward, IoLockClosed, IoReorderTwo } from 'react-icons/io5';

import IconButton from '../../../common/components/buttons/IconButton';
import Tooltip from '../../../common/components/tooltip/Tooltip';
import { useIsEntryCopyTarget } from '../../../common/stores/entryCopyStore';
import { cx, timerPlaceholder } from '../../../common/utils/styleUtils';
import { formatDuration } from '../../../common/utils/time';
import RowText from '../common/RowText';
import { useSingleSelectRow } from '../common/useRundownRow';
import { formatRowTime } from '../rundown-event/rundownEvent.utils';

import style from './RundownGroup.module.scss';

interface RundownGroupProps {
  data: OntimeGroup;
  colour: string;
  hasCursor: boolean;
  collapsed: boolean;
  isEditMode: boolean;
  quickAdd?: ReactNode;
  onCollapse: (collapsed: boolean, groupId: EntryId) => void;
  onEdit: (id: EntryId) => void;
  onMenu: (event: MouseEvent<HTMLElement>, id: EntryId) => void;
}

//TODO: the group should maybe include a multiple day indicator
export default function RundownGroup({
  data,
  colour,
  hasCursor,
  collapsed,
  isEditMode,
  quickAdd,
  onCollapse,
  onEdit,
  onMenu,
}: RundownGroupProps) {
  'use memo';

  const isCopyTarget = useIsEntryCopyTarget(data.id);
  const { isEditing, setNodeRef, setHandleRef, handleProps, dragStyle, handleClick, handleContextMenu } =
    useSingleSelectRow({
      id: data.id,
      type: SupportedEntry.Group,
      isEditMode,
      canType: isEditMode,
      isOnlySelected: hasCursor,
      onMenu,
    });

  return (
    <div
      className={cx([
        style.group,
        hasCursor && style.selected,
        !collapsed && style.expanded,
        isCopyTarget && style.copyTarget,
      ])}
      ref={setNodeRef}
      onClick={handleClick}
      onDoubleClick={() => onEdit(data.id)}
      onContextMenu={handleContextMenu}
      style={{ ...dragStyle, '--group-colour': colour }}
      data-testid='rundown-group'
    >
      <IconButton
        aria-label={collapsed ? 'Expand' : 'Collapse'}
        aria-expanded={!collapsed}
        variant='ghosted-white'
        className={style.collapse}
        onClick={() => onCollapse(!collapsed, data.id)}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        {collapsed ? <IoChevronForward /> : <IoChevronDown />}
      </IconButton>
      <div className={style.title}>
        <RowText
          entryId={data.id}
          field='title'
          value={data.title}
          emptyLabel='Untitled group'
          placeholder='Group title'
          isEditing={isEditing}
        />
      </div>
      <div className={style.time}>{formatGroupTime(data.timeStart)}</div>
      <div className={style.time}>{formatGroupTime(data.timeEnd)}</div>
      <GroupDuration duration={data.duration} targetDuration={data.targetDuration} />
      <div className={style.last}>
        {isEditMode && (
          <div className={style.handle} ref={setHandleRef} {...handleProps}>
            <IoReorderTwo className={style.grip} />
          </div>
        )}
        {/* an open group shows its entries, a collapsed one says how many it holds */}
        {collapsed && (
          <span className={style.entries}>
            {data.entries.length} {data.entries.length === 1 ? 'entry' : 'entries'}
          </span>
        )}
      </div>
      {quickAdd}
    </div>
  );
}

function GroupDuration({ duration, targetDuration }: Pick<OntimeGroup, 'duration' | 'targetDuration'>) {
  if (targetDuration === null) {
    return <div className={style.duration}>{formatDuration(duration)}</div>;
  }

  const offset = Math.abs(duration - targetDuration);

  return (
    <Tooltip text={`Target duration ${formatDuration(targetDuration)}`} render={<div />} className={style.duration}>
      <span className={style.target}>
        <IoLockClosed className={style.lockIcon} />
        {formatDuration(duration)}
      </span>
      {offset > 0 && (
        <span className={style.offset}>
          {formatDuration(offset, offset > 2 * MILLIS_PER_MINUTE)} {duration > targetDuration ? 'over' : 'under'}
        </span>
      )}
    </Tooltip>
  );
}

/** an empty group has no times */
function formatGroupTime(time: MaybeNumber) {
  return time === null ? timerPlaceholder : formatRowTime(time);
}
