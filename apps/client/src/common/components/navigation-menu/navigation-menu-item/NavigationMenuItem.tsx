import { PropsWithChildren } from 'react';

import { isKeyEnter, isKeySpace } from '../../../utils/keyEvent';
import { cx } from '../../../utils/styleUtils';

import style from './NavigationMenuItem.module.scss';

interface NavigationMenuItemProps {
  active?: boolean;
  className?: string;
  onClick: () => void;
  /** called when the row is about to be used (pointed at, touched or focused), can be called many times */
  onPrepare?: () => void;
}

/** A row in the navigation menu, and the single place which decides how a row reacts to input */
export default function NavigationMenuItem({
  active,
  className,
  children,
  onClick,
  onPrepare,
}: PropsWithChildren<NavigationMenuItemProps>) {
  return (
    <div
      className={cx([style.link, active && style.current, className])}
      tabIndex={0}
      role='button'
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      onPointerEnter={onPrepare}
      onFocus={onPrepare}
      onKeyDown={(event) => {
        if (isKeyEnter(event) || isKeySpace(event)) {
          event.preventDefault();
          event.stopPropagation();
          onClick();
        }
      }}
    >
      {children}
    </div>
  );
}
