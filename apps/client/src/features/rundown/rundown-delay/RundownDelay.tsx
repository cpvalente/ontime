import { EntryId, OntimeDelay, SupportedEntry } from 'ontime-types';
import { MouseEvent, ReactNode, useEffect, useId, useRef, useState } from 'react';
import { IoReorderTwo } from 'react-icons/io5';

import Button from '../../../common/components/buttons/Button';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useReadIsActiveRundownScope } from '../../../common/context/RundownScopeContext';
import { useIsEntryCopyTarget } from '../../../common/stores/entryCopyStore';
import { cx } from '../../../common/utils/styleUtils';
import { useSingleSelectRow } from '../common/useRundownRow';
import { formatDelay } from './delay.utils';
import DelayInput from './DelayInput';
import DelayPreview from './DelayPreview';

import fieldStyle from '../common/RowField.module.scss';
import style from './RundownDelay.module.scss';

interface RundownDelayProps {
  data: OntimeDelay;
  hasCursor: boolean;
  isEditMode: boolean;
  quickAdd?: ReactNode;
  onMenu: (event: MouseEvent<HTMLElement>, id: EntryId) => void;
}

export default function RundownDelay({ data, hasCursor, isEditMode, quickAdd, onMenu }: RundownDelayProps) {
  'use memo';

  const { applyDelay, deleteEntry } = useEntryActionsContext();
  const handleRef = useRef<HTMLDivElement | null>(null);
  const [typed, setTyped] = useState<string | null>(null);
  const previewId = useId();
  const isCopyTarget = useIsEntryCopyTarget(data.id);
  const readIsActiveScope = useReadIsActiveRundownScope();
  const { setNodeRef, handleProps, dragStyle, handleClick, handleContextMenu } = useSingleSelectRow({
    id: data.id,
    type: SupportedEntry.Delay,
    isEditMode,
    // a delay is typed in its row in both modes
    canType: true,
    isOnlySelected: hasCursor,
    onMenu,
  });

  // the row also mounts when scrolled into view: only the rundown the user works in may take the focus
  useEffect(() => {
    const handle = handleRef.current;
    // a field of the row which has the focus keeps it
    if (!hasCursor || !handle || handle.parentElement?.contains(document.activeElement)) return;
    if (readIsActiveScope()) handle.focus();
  }, [data.id, hasCursor, readIsActiveScope]);

  return (
    <div
      className={cx([style.delay, hasCursor && style.selected, isCopyTarget && style.copyTarget])}
      ref={setNodeRef}
      style={dragStyle}
      onClick={handleClick}
      onContextMenu={handleContextMenu}
      data-testid='rundown-delay'
    >
      <div className={style.handle} ref={handleRef} {...handleProps}>
        <IoReorderTwo className={style.grip} />
      </div>
      <div className={style.text}>
        <span className={style.label}>Delay</span>
        <span className={style.preview} id={previewId}>
          {typed !== null && <DelayPreview delay={data} typed={typed} />}
        </span>
      </div>
      <span
        className={cx([fieldStyle.time, hasCursor && fieldStyle.editingTime, style.value])}
        data-field='duration'
        data-testid='delay-value'
      >
        <span className={fieldStyle.value}>{formatDelay(data.duration)}</span>
        {hasCursor && <DelayInput delay={data} typed={typed} setTyped={setTyped} descriptionId={previewId} />}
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
