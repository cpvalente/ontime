import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CSSProperties, MouseEvent, ReactNode, useRef } from 'react';
import { IoChevronDown } from 'react-icons/io5';

import type { CuesheetHeaderCell } from '../cuesheetTable.features';

import style from '../CuesheetTable.module.scss';

interface SortableCellProps {
  header: CuesheetHeaderCell;
  onMenu: (event: MouseEvent<HTMLElement>, header: CuesheetHeaderCell, opener: HTMLElement) => void;
  children: ReactNode;
}

/** The header of a column: a drag moves it, a click opens its menu */
export default function SortableCell({ header, onMenu, children }: SortableCellProps) {
  const { column } = header;
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: column.id });
  const labelRef = useRef<HTMLButtonElement>(null);
  const fieldColour = column.columnDef.meta?.colour;

  const cellStyle: CSSProperties = {
    width: `calc(var(--header-${header.id}-size) * 1px)`,
    '--field-colour': fieldColour ?? '',
    zIndex: isDragging ? 2 : 'inherit',
    transform: CSS.Translate.toString(transform),
    transition,
  };

  const openMenu = (event: MouseEvent<HTMLElement>) => {
    // holding a finger on the header drags it, which some browsers also take for a right click
    if (isDragging || !labelRef.current) {
      event.preventDefault();
      return;
    }
    onMenu(event, header, labelRef.current);
  };

  const startResize = header.getResizeHandler();

  return (
    <th
      ref={setNodeRef}
      className={fieldColour && style.customField}
      style={cellStyle}
      colSpan={header.colSpan}
      tabIndex={-1}
      onContextMenu={openMenu}
    >
      <button
        ref={labelRef}
        type='button'
        className={style.columnLabel}
        aria-haspopup='menu'
        {...listeners}
        onClick={openMenu}
      >
        {children}
        <IoChevronDown className={style.menuArrow} aria-hidden />
      </button>
      <div
        onDoubleClick={() => column.resetSize()}
        onMouseDown={(event) => {
          // the right button opens the menu, as Ctrl and click does in macOS
          if (event.button === 0 && !event.ctrlKey) startResize(event);
        }}
        onTouchStart={startResize}
        className={style.resizer}
      />
    </th>
  );
}
