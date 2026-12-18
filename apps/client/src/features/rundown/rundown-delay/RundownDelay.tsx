import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { OntimeDelay } from 'ontime-types';
import { useEffect, useRef } from 'react';
import { IoCheckmarkDone, IoClose, IoReorderTwo } from 'react-icons/io5';

import Button from '../../../common/components/buttons/Button';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useReadIsActiveRundownScope } from '../../../common/context/RundownScopeContext';
import { useIsEntryCopyTarget } from '../../../common/stores/entryCopyStore';
import { cx } from '../../../common/utils/styleUtils';
import DelayInput from './DelayInput';

import style from './RundownDelay.module.scss';

interface RundownDelayProps {
  data: OntimeDelay;
  hasCursor: boolean;
}

export default function RundownDelay({ data, hasCursor }: RundownDelayProps) {
  'use memo';

  const { applyDelay, deleteEntry } = useEntryActionsContext();
  const handleRef = useRef<null | HTMLSpanElement>(null);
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
  });

  const dragStyle = {
    zIndex: isDragging ? 2 : 'inherit',
    opacity: isDragging ? 0.5 : undefined,
    transform: CSS.Translate.toString(transform),
    transition,
  };

  // the row also mounts when scrolled into view: only the rundown the user works in may take the focus
  useEffect(() => {
    if (hasCursor && readIsActiveScope()) {
      handleRef?.current?.focus();
    }
  }, [hasCursor, readIsActiveScope]);

  const applyDelayHandler = () => {
    applyDelay(data.id);
  };

  const cancelDelayHandler = () => {
    deleteEntry([data.id]);
  };

  return (
    <div
      className={cx([style.delay, hasCursor && style.hasCursor, isCopyTarget && style.copyTarget])}
      ref={setNodeRef}
      style={dragStyle}
      data-testid='rundown-delay'
    >
      <span className={style.drag} ref={handleRef} {...dragAttributes} {...dragListeners}>
        <IoReorderTwo />
      </span>
      <DelayInput eventId={data.id} duration={data.duration} />
      <Button onClick={applyDelayHandler} variant='ghosted-white'>
        <IoCheckmarkDone /> Make permanent
      </Button>
      <Button onClick={cancelDelayHandler} variant='ghosted-white'>
        <IoClose />
        Cancel
      </Button>
    </div>
  );
}
