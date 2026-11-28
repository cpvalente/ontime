import { PropsWithChildren } from 'react';

import EmptyImage from '../../../assets/images/empty.svg?react';

import style from './ViewMessage.module.scss';

interface ViewMessageProps {
  title: string;
  description?: string;
}

/** Full page message for views, eg: page not found or data that could not load */
export default function ViewMessage({ title, description, children }: PropsWithChildren<ViewMessageProps>) {
  return (
    <div className={style.page}>
      <section className={style.content}>
        <EmptyImage className={style.illustration} aria-hidden />
        <h1 className={style.title}>{title}</h1>
        {description && <p className={style.description}>{description}</p>}
        {children && <div className={style.actions}>{children}</div>}
      </section>
    </div>
  );
}
