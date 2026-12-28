import { PropsWithChildren } from 'react';

import { cx } from '../../../../common/utils/styleUtils';

import style from './MutedText.module.scss';

interface MutedTextProps {
  numeric?: boolean;
  /** the user set this value, the others follow from it */
  isSet?: boolean;
}

export default function MutedText({ numeric, isSet, children }: PropsWithChildren<MutedTextProps>) {
  return <span className={cx([style.muted, numeric && style.numeric, isSet && style.set])}>{children}</span>;
}
