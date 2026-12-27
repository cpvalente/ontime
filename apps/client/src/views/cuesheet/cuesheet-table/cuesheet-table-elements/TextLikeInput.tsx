import { HTMLAttributes, PropsWithChildren, memo } from 'react';

import { cx } from '../../../../common/utils/styleUtils';

import style from './TextLikeInput.module.scss';

interface TextLikeInputProps extends HTMLAttributes<HTMLDivElement> {
  offset?: 'over' | 'under';
  muted?: boolean;
}

export default memo(TextLikeInput);

function TextLikeInput({ offset, muted, children, className, ...elementProps }: PropsWithChildren<TextLikeInputProps>) {
  return (
    <div
      className={cx([style.textInput, offset && style[offset], muted && style.muted, className])}
      tabIndex={0}
      {...elementProps}
    >
      {children}
    </div>
  );
}
