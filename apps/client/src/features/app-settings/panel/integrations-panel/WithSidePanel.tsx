import { type ReactNode, useState } from 'react';

import Button from '../../../../common/components/buttons/Button';
import { cx } from '../../../../common/utils/styleUtils';

import style from './AutomationForm.module.scss';

interface WithSidePanelProps {
  side: ReactNode;
  toggleLabel: ReactNode;
  /** receives the button that shows the side panel on narrow layouts, for the main content to place */
  children: (toggle: ReactNode) => ReactNode;
}

/** Puts a panel beside the main content, or behind a toggle below it when the space is narrow */
export default function WithSidePanel({ side, toggleLabel, children }: WithSidePanelProps) {
  const [showSide, setShowSide] = useState(false);
  const toggle = (
    <Button
      variant='ghosted'
      className={style.sideToggle}
      aria-pressed={showSide}
      onClick={() => setShowSide((show) => !show)}
    >
      {toggleLabel}
    </Button>
  );

  return (
    <div className={cx([style.sideContainer, showSide && style.sideOpen])}>
      <div className={style.sideLayout}>
        <div className={style.sideMain}>{children(toggle)}</div>
        {side}
      </div>
    </div>
  );
}
