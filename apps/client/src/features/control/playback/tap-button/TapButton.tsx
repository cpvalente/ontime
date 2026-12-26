import { Playback } from 'ontime-types';
import { ForwardedRef, PropsWithChildren, forwardRef } from 'react';

import { cx } from '../../../../common/utils/styleUtils';

import style from './TapButton.module.scss';

interface TapButtonProps {
  disabled?: boolean;
  onClick: () => void;
  theme?: Playback | 'neutral' | 'start' | 'next';
  active?: boolean;
  className?: string;
  /** names a button which only has an icon */
  label?: string;
}

const TapButton = forwardRef((props: PropsWithChildren<TapButtonProps>, ref: ForwardedRef<HTMLButtonElement>) => {
  const { children, disabled, onClick, theme = 'neutral', active, className, label } = props;

  return (
    <button
      className={cx([style.tapButton, className, style[theme], active && style.active])}
      disabled={disabled}
      aria-label={label}
      title={label}
      type='button'
      onClick={onClick}
      ref={ref}
    >
      {children}
    </button>
  );
});

TapButton.displayName = 'TabButton';
export default TapButton;
