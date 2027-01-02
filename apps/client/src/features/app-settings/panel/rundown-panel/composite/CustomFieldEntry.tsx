import { useSortable } from '@dnd-kit/sortable';
import { CustomField } from 'ontime-types';
import { IoPencil, IoReorderTwo, IoTrash } from 'react-icons/io5';

import IconButton from '../../../../../common/components/buttons/IconButton';
import CopyTag from '../../../../../common/components/copy-tag/CopyTag';
import Swatch from '../../../../../common/components/input/colour-input/Swatch';
import Tag from '../../../../../common/components/tag/Tag';
import * as Panel from '../../../panel-utils/PanelUtils';

import style from '../RundownPanel.module.scss';

interface CustomFieldEntryProps {
  colour: string;
  label: string;
  fieldKey: string;
  type: CustomField['type'];
  onEdit: () => void;
  onDelete: () => void;
}

export default function CustomFieldEntry(props: CustomFieldEntryProps) {
  const { colour, label, fieldKey, type, onEdit, onDelete } = props;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging, isOver, activeIndex, index } =
    useSortable({
      id: fieldKey,
    });

  const dropPlacement =
    isOver && activeIndex >= 0 && activeIndex !== index ? (activeIndex < index ? 'after' : 'before') : undefined;

  return (
    <tr ref={setNodeRef} data-drop-placement={dropPlacement} className={isDragging ? style.dragging : undefined}>
      <td>
        <button
          type='button'
          className={style.dragHandle}
          ref={setActivatorNodeRef}
          aria-label={`Reorder ${label}`}
          {...attributes}
          {...listeners}
        >
          <IoReorderTwo />
        </button>
      </td>
      <td>
        <Swatch color={colour} />
      </td>
      <td>
        <Tag>{type}</Tag>
      </td>
      <td className={style.halfWidth}>{label}</td>
      <td className={style.fullWidth}>
        <CopyTag size='small' copyValue={fieldKey} label={`key of ${label}`}>
          {fieldKey}
        </CopyTag>
      </td>
      <Panel.RowActions>
        <IconButton variant='ghosted-white' aria-label={`Edit ${label}`} onClick={onEdit}>
          <IoPencil />
        </IconButton>
        <IconButton variant='ghosted-destructive' aria-label={`Delete ${label}`} onClick={onDelete}>
          <IoTrash />
        </IconButton>
      </Panel.RowActions>
    </tr>
  );
}
