import { PropsWithChildren, ReactNode } from 'react';

import style from './ControlSection.module.scss';

interface ControlSectionProps {
  title: string;
  /** what sits at the end of the heading: state in words and icon buttons */
  actions?: ReactNode;
}

export default function ControlSection({ title, actions, children }: PropsWithChildren<ControlSectionProps>) {
  return (
    <section className={style.section}>
      <div className={style.heading}>
        <h3 className={style.title}>{title}</h3>
        {actions && <div className={style.actions}>{actions}</div>}
      </div>
      {children}
    </section>
  );
}
