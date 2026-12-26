import { PropsWithChildren, ReactNode } from 'react';

import style from '../EntryEditor.module.scss';

interface EditorSectionProps {
  title?: ReactNode;
  /** sits at the right of the heading */
  action?: ReactNode;
}

export default function EditorSection({ title, action, children }: PropsWithChildren<EditorSectionProps>) {
  return (
    <section className={style.section}>
      {title && (
        <div className={style.heading}>
          <h3>{title}</h3>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
