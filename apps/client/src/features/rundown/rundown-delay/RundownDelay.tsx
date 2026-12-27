import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EntryId, OntimeDelay } from 'ontime-types';
import { MouseEvent, ReactNode, useEffect, useRef } from 'react';
import { IoReorderTwo } from 'react-icons/io5';

import Button from '../../../common/components/buttons/Button';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useReadIsActiveRundownScope } from '../../../common/context/RundownScopeContext';
import { useIsEntryCopyTarget } from '../../../common/stores/entryCopyStore';
import { cx } from '../../../common/utils/styleUtils';
import { formatDuration } from '../../../common/utils/time';
import { applyFieldFocus, getFieldOf, requestFieldFocus } from '../common/fieldFocus';
import { useEventSelection } from '../useEventSelection';
import { DelayTarget, formatDelay } from './delay.utils';
import DelayInput from './DelayInput';

import fieldStyle from '../common/RowField.module.scss';
import style from './RundownDelay.module.scss';

interface RundownDelayProps {
  data: OntimeDelay;
  /** the first event it moves */
  target: DelayTarget | null;
  hasCursor: boolean;
  isEditMode: boolean;
  quickAdd?: ReactNode;
  onMenu: (event: MouseEvent<HTMLElement>, id: EntryId) => void;
}

export default function RundownDelay({ data, target, hasCursor, isEditMode, quickAdd, onMenu }: RundownDelayProps) {
  'use memo';

  const { applyDelay, deleteEntry } = useEntryActionsContext();
  const selectSingleEntry = useEventSelection((state) => state.setSingleEntrySelection);
  const handleRef = useRef<HTMLDivElement | null>(null);
  const isCopyTarget = useIsEntryCopyTarget(data.id);
  const readIsActiveScope = useReadIsActiveRundownScope();

  const {
    attributes: dragAttributes,
    listeners: dragListeners,
    setNodeRef,
    isDragging,
    transform,
    transition,
  } = useSortable({
    id: data.id,
    data: {
      type: 'delay',
    },
    animateLayoutChanges: () => false,
    disabled: { draggable: !isEditMode },
  });

  const dragStyle = {
    zIndex: isDragging ? 2 : undefined,
    opacity: isDragging ? 0.5 : undefined,
    transform: CSS.Translate.toString(transform),
    transition,
  };

  // the row also mounts when scrolled into view: only the rundown the user works in may take the focus
  useEffect(() => {
    const handle = handleRef.current;
    // the keyboard may ask to type in it
    if (hasCursor && applyFieldFocus(data.id, handle?.parentElement ?? null)) return;
    // a click in the input selects the row, and keeps the focus where it is
    if (!hasCursor || !handle || handle.parentElement?.contains(document.activeElement)) return;
    if (readIsActiveScope()) handle.focus();
  }, [data.id, hasCursor, readIsActiveScope]);

  const handleClick = (event: MouseEvent) => {
    event.stopPropagation();
    const field = getFieldOf(event.target);
    if (!hasCursor && field) requestFieldFocus(data.id, field);
    selectSingleEntry({ id: data.id });
  };

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    // the menu acts on this entry alone, so the selection should show that
    selectSingleEntry({ id: data.id });
    onMenu(event, data.id);
  };

  return (
    <div
      className={cx([
        style.delay,
        data.duration < 0 && style.ahead,
        hasCursor && style.selected,
        isCopyTarget && style.copyTarget,
      ])}
      ref={setNodeRef}
      style={dragStyle}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      data-testid='rundown-delay'
    >
      <div className={style.handle} ref={handleRef} {...(isEditMode ? { ...dragAttributes, ...dragListeners } : {})}>
        <IoReorderTwo className={style.grip} />
      </div>
      <span className={style.label}>Delay</span>
      <span className={style.reach}>{getReach(data.duration, target)}</span>
      <span
        className={cx([fieldStyle.time, hasCursor && fieldStyle.editingTime, style.value])}
        data-field='duration'
        data-testid='delay-value'
      >
        <span className={fieldStyle.value}>{formatDelay(data.duration)}</span>
        {hasCursor && <DelayInput delayId={data.id} duration={data.duration} />}
      </span>
      <div className={style.actions}>
        {isEditMode && (
          <Button
            size='small'
            variant='ghosted-white'
            onClick={(event) => {
              // the row is gone after this, it should not become the selection
              event.stopPropagation();
              applyDelay(data.id);
            }}
          >
            Make permanent
          </Button>
        )}
        <Button
          size='small'
          variant='ghosted-white'
          onClick={(event) => {
            event.stopPropagation();
            deleteEntry([data.id]);
          }}
        >
          Remove
        </Button>
      </div>
      {quickAdd}
    </div>
  );
}

/** Which events move, and by how much in all when other delays already move them */
function getReach(duration: number, target: DelayTarget | null): string {
  if (!target) return 'No event after it';
  const from = `${target.title || target.cue || 'Untitled'} onwards`;
  if (target.delay === duration) return from;
  if (target.delay === 0) return `${from}, on plan in total`;
  return `${from}, ${formatDuration(Math.abs(target.delay), false)} ${target.delay < 0 ? 'early' : 'late'} in total`;
}
