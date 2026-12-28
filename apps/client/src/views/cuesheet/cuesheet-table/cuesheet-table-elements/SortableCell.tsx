import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CSSProperties, ReactNode } from 'react';

import type { CuesheetHeaderCell } from '../cuesheetTable.features';

import style from '../CuesheetTable.module.scss';

interface SortableCellProps {
  columnId: string;
  colSpan: number;
  injectedStyles: CSSProperties;
  fieldColour?: string;
  children: ReactNode;
  draggable: ReactNode;
}

export function SortableCell({
  columnId,
  colSpan,
  injectedStyles,
  fieldColour,
  children,
  draggable,
}: SortableCellProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: columnId,
  });

  // build drag styles
  const dragStyle: CSSProperties = {
    ...injectedStyles,
    '--field-colour': fieldColour ?? '',
    zIndex: isDragging ? 2 : 'inherit',
    transform: CSS.Translate.toString(transform),
    transition,
  };

  return (
    <th ref={setNodeRef} className={fieldColour && style.customField} style={dragStyle} colSpan={colSpan} tabIndex={-1}>
      <div {...attributes} {...listeners}>
        {children}
      </div>
      {draggable}
    </th>
  );
}

export function TableCell({ colSpan, injectedStyles, fieldColour, children, draggable }: SortableCellProps) {
  return (
    <th
      className={fieldColour && style.customField}
      style={{ ...injectedStyles, '--field-colour': fieldColour ?? '' }}
      colSpan={colSpan}
      tabIndex={-1}
    >
      <div>{children}</div>
      {draggable}
    </th>
  );
}

interface DraggableProps {
  header: CuesheetHeaderCell;
}

export function Draggable({ header }: DraggableProps) {
  return (
    <div
      onDoubleClick={() => header.column.resetSize()}
      onMouseDown={header.getResizeHandler()}
      onTouchStart={header.getResizeHandler()}
      className={style.resizer}
    />
  );
}
