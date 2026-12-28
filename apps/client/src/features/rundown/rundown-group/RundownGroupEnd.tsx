import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { type RowDragData, getRowDragId } from '../dnd/rundownDnd.utils';

import style from './RundownGroupEnd.module.scss';

interface RundownGroupEndProps {
  id: string;
  colour: string;
}

export default function RundownGroupEnd({ id, colour }: RundownGroupEndProps) {
  const { scopeId } = useRundownScope();
  const data: RowDragData = { kind: 'row', scopeId, rowId: id, type: 'end-group', parent: null };
  const {
    attributes: dragAttributes,
    listeners: dragListeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({
    id: getRowDragId(scopeId, id),
    data,
    animateLayoutChanges: () => false,
    disabled: true, // we do not want to drag end groups
  });

  const dragStyle = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      className={style.groupEnd}
      ref={setNodeRef}
      {...dragAttributes}
      {...dragListeners}
      style={{
        ...dragStyle,
        '--group-colour': colour,
      }}
      tabIndex={-1}
    />
  );
}
