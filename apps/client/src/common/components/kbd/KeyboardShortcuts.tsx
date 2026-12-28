import { Fragment, type PropsWithChildren, type ReactNode } from 'react';

import Kbd from './Kbd';

import style from './KeyboardShortcuts.module.scss';

export function ShortcutGroups({ children }: PropsWithChildren) {
  return <div className={style.groups}>{children}</div>;
}

interface ShortcutGroupProps {
  title: string;
  /** what holds for every shortcut in the group */
  hint?: ReactNode;
}

export function ShortcutGroup({ title, hint, children }: PropsWithChildren<ShortcutGroupProps>) {
  return (
    <section>
      <div className={style.heading}>
        <h3>{title}</h3>
        {hint && <span>{hint}</span>}
      </div>
      {children}
    </section>
  );
}

interface ShortcutProps {
  label: string;
  /** held while pressing any of the keys */
  hold?: string[];
  /** one key for each action in the label, eg: up / down */
  keys: string[];
}

export function Shortcut({ label, hold = [], keys }: ShortcutProps) {
  return (
    <div className={style.row}>
      <span>{label}</span>
      <span className={style.keys}>
        {hold.map((key) => (
          <Kbd key={key}>{key}</Kbd>
        ))}
        {keys.map((key, index) => (
          <Fragment key={key}>
            {index > 0 && <span>/</span>}
            <Kbd>{key}</Kbd>
          </Fragment>
        ))}
      </span>
    </div>
  );
}
