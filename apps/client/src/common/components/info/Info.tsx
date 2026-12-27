import { PropsWithChildren } from 'react';
import { IoWarning } from 'react-icons/io5';

import { cx } from '../../utils/styleUtils';

import style from './Info.module.scss';

interface InfoProps {
  className?: string;
  type: 'warning' | 'error';
}

interface InfoSectionProps {
  className?: string;
}

function InfoTitle({ className, children }: PropsWithChildren<InfoSectionProps>) {
  return <p className={cx([style.title, className])}>{children}</p>;
}

function InfoBody({ className, children }: PropsWithChildren<InfoSectionProps>) {
  return <p className={cx([style.body, className])}>{children}</p>;
}

/** Something the user must know before acting. For an explanation, use Help */
function InfoRoot({ className, type, children }: PropsWithChildren<InfoProps>) {
  return (
    <div className={cx([style.infoLabel, style[type], className])}>
      <IoWarning />
      <div className={style.content}>{children}</div>
    </div>
  );
}

const Info = Object.assign(InfoRoot, {
  Title: InfoTitle,
  Body: InfoBody,
});

export default Info;
