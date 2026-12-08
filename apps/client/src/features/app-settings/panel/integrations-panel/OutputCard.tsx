import type { ReactNode } from 'react';
import { IoTrash } from 'react-icons/io5';

import IconButton from '../../../../common/components/buttons/IconButton';
import Tag from '../../../../common/components/tag/Tag';

import style from './AutomationForm.module.scss';

interface OutputCardProps {
  /** the output's place in the action, outputs are sent in this order */
  position: number;
  label: string;
  kindClass?: string;
  summary?: string;
  unavailableReason?: string;
  onDelete: () => void;
  children: ReactNode;
}

export default function OutputCard({
  position,
  label,
  kindClass,
  summary,
  unavailableReason,
  onDelete,
  children,
}: OutputCardProps) {
  return (
    <div className={style.card}>
      <div className={style.cardHeader}>
        <span className={style.cardPosition}>{position}.</span>
        <Tag className={kindClass}>{label}</Tag>
        <span className={style.cardSummary}>{summary}</span>
        {unavailableReason && <Tag variant='warning'>{unavailableReason}</Tag>}
        <IconButton aria-label='Delete output' variant='ghosted-destructive' onClick={onDelete}>
          <IoTrash />
        </IconButton>
      </div>
      <div className={style.cardBody}>{children}</div>
    </div>
  );
}
