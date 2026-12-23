import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EntryId } from 'ontime-types';
import { MouseEvent, useCallback, useContext, useRef } from 'react';
import { IoReorderTwo, IoTrash } from 'react-icons/io5';

import Input from '../../../common/components/input/input/Input';
import useReactiveTextInput from '../../../common/components/input/text-input/useReactiveTextInput';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { useContextMenu } from '../../../common/hooks/useContextMenu';
import { useIsEntryCopyTarget } from '../../../common/stores/entryCopyStore';
import { deviceAlt } from '../../../common/utils/deviceUtils';
import { cx, getAccessibleColour } from '../../../common/utils/styleUtils';
import { clipboardOptions } from '../rundownClipboard';
import { EditInModalContext, editInModalOptions } from '../split/EditInModalContext';
import { useEventSelection } from '../useEventSelection';

import style from './RundownMilestone.module.scss';

interface RundownMilestoneProps {
  colour: string;
  cue: string;
  entryId: EntryId;
  hasCursor: boolean;
  title: string;
}

export default function RundownMilestone({ colour, cue, entryId, hasCursor, title }: RundownMilestoneProps) {
  'use memo';

  const entryActions = useEntryActionsContext();
  const { updateEntry, deleteEntry } = entryActions;

  const selectSingleEntry = useEventSelection((state) => state.setSingleEntrySelection);
  const isCopyTarget = useIsEntryCopyTarget(entryId);
  const isEditInModal = useContext(EditInModalContext);
  const scope = useRundownScope();

  const [onContextMenu] = useContextMenu<HTMLDivElement>(() => [
    ...editInModalOptions(isEditInModal, entryId, scope),
    ...clipboardOptions(entryId, scope, entryActions),
    { type: 'divider' },
    {
      type: 'item',
      label: 'Delete',
      icon: IoTrash,
      shortcut: `${deviceAlt}+Backspace`,
      onClick: () => deleteEntry([entryId]),
    },
  ]);

  const {
    attributes: dragAttributes,
    listeners: dragListeners,
    setNodeRef,
    isDragging,
    transform,
    transition,
  } = useSortable({
    id: entryId,
    data: {
      type: 'milestone',
    },
    animateLayoutChanges: () => false,
  });

  const handleFocusClick = (event: MouseEvent) => {
    event.stopPropagation();

    selectSingleEntry({ id: entryId });
  };

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>) => {
    // the menu acts on this entry alone, so the selection should show that
    selectSingleEntry({ id: entryId });
    onContextMenu(event);
  };

  const handleUpdate = (field: 'cue' | 'title', value: string) => {
    updateEntry({ id: entryId, [field]: value });
  };

  const dragStyle = {
    zIndex: isDragging ? 2 : 'inherit',
    opacity: isDragging ? 0.5 : undefined,
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const binderColours = colour && getAccessibleColour(colour);

  return (
    <div
      className={cx([style.milestone, hasCursor ? style.hasCursor : null, isCopyTarget ? style.copyTarget : null])}
      ref={setNodeRef}
      onClick={handleFocusClick}
      onContextMenu={handleContextMenu}
      style={dragStyle}
      data-testid='rundown-milestone'
    >
      <div className={style.binder} style={{ ...binderColours }} {...dragAttributes} {...dragListeners}>
        <span className={style.drag}>
          <IoReorderTwo />
        </span>
      </div>
      <MilestoneTextInput field='cue' initialValue={cue} placeholder='Cue' submitHandler={handleUpdate} />
      <MilestoneTextInput field='title' initialValue={title} placeholder='Title' submitHandler={handleUpdate} />
    </div>
  );
}

interface MilestoneTextInputProps {
  field: 'cue' | 'title';
  initialValue: string;
  placeholder?: string;
  submitHandler: (field: 'cue' | 'title', value: string) => void;
}

function MilestoneTextInput({ field, initialValue, placeholder, submitHandler }: MilestoneTextInputProps) {
  const ref = useRef<HTMLInputElement | null>(null);
  const submitCallback = useCallback((newValue: string) => submitHandler(field, newValue), [field, submitHandler]);
  const { value, onChange, onBlur, onKeyDown } = useReactiveTextInput(initialValue, submitCallback, ref, {
    submitOnEnter: true,
  });

  return (
    <Input
      id={field}
      ref={ref}
      fluid
      value={value}
      placeholder={placeholder}
      onChange={onChange}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    />
  );
}
