import { HTMLAttributes, PropsWithChildren, memo } from 'react';

import { cx } from '../../../../common/utils/styleUtils';

import style from './TextLikeInput.module.scss';

interface TextLikeInputProps extends HTMLAttributes<HTMLDivElement> {
  muted?: boolean;
}

export default memo(TextLikeInput);

function TextLikeInput({ muted, children, className, ...elementProps }: PropsWithChildren<TextLikeInputProps>) {
  return (
    <div className={cx([style.textInput, muted && style.muted, className])} {...elementProps}>
      {children}
    </div>
  );
}
