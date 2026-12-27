import { Playback } from 'ontime-types';
import { PropsWithChildren } from 'react';

import { cx } from '../../../../common/utils/styleUtils';

import style from './PlaybackButton.module.scss';

interface PlaybackButtonProps {
  /** the colour says what a press does */
  theme: 'start' | 'next' | Exclude<Playback, Playback.Armed>;
  disabled?: boolean;
  onClick: () => void;
  active?: boolean;
  className?: string;
  /** names a button which only has an icon */
  label?: string;
}

export default function PlaybackButton({
  theme,
  disabled,
  onClick,
  active,
  className,
  label,
  children,
}: PropsWithChildren<PlaybackButtonProps>) {
  return (
    <button
      className={cx([style.playbackButton, className, style[theme], active && style.active])}
      disabled={disabled}
      aria-label={label}
      title={label}
      type='button'
      onClick={onClick}
    >
      {children}
    </button>
  );
}
