import { ReactNode } from 'react';

import { cx } from '../../../common/utils/styleUtils';

import style from './TimeLayout.module.scss';

interface TimeLayoutProps {
  label: string;
  value: string;
  state?: 'muted' | 'waiting' | 'active';
  className?: string;
}

export function TimeColumn({ label, value, state = 'active', className }: TimeLayoutProps) {
  return (
    <div className={cx([style.column, className])} data-state={state}>
      <span className={style.label}>{label}</span>
      <span className={style.clock}>{value}</span>
    </div>
  );
}

interface WrappedInTimeColumnProps {
  label: string;
  state?: 'muted' | 'waiting' | 'active';
  className?: string;
  render: (className: string) => ReactNode;
}

export function WrappedInTimeColumn({ label, state = 'active', className, render }: WrappedInTimeColumnProps) {
  return (
    <div className={cx([style.column, className])} data-state={state}>
      <span className={style.label}>{label}</span>
      {render(style.clock)}
    </div>
  );
}
