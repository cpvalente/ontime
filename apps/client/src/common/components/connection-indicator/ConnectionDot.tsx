import { cx } from '../../utils/styleUtils';

import style from './ConnectionDot.module.scss';

export type ConnectionNotice = 'reconnecting' | 'disconnected' | 'recovered';

interface ConnectionDotProps {
  notice: ConnectionNotice;
}

export default function ConnectionDot({ notice }: ConnectionDotProps) {
  return <span className={cx([style.dot, style[notice]])} />;
}
