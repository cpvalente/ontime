import { MaybeNumber } from 'ontime-types';
import { millisToString } from 'ontime-utils';

import { cx, enDash } from '../../../../common/utils/styleUtils';

import style from './TimerDigits.module.scss';

interface TimerDigitsProps {
  time: MaybeNumber;
  /** sets the size and the colour */
  className: string;
}

/** The running time: always hours, minutes and seconds with room for the sign, so the digits never move or change size */
export default function TimerDigits({ time, className }: TimerDigitsProps) {
  if (time === null) {
    return (
      <div className={cx([style.digits, className, style.empty])} role='img' aria-label='No timer'>
        <span className={style.sign} />
        <Dashes />:<Dashes />:<Dashes />
      </div>
    );
  }

  const display = millisToString(time);
  const isNegative = display.startsWith('-');
  return (
    <div className={cx([style.digits, className])}>
      <span className={style.sign}>{isNegative && '-'}</span>
      {isNegative ? display.slice(1) : display}
    </div>
  );
}

/** Two digits without a value, each dash is as wide as the digit it stands for */
function Dashes() {
  return (
    <>
      <span className={style.dash}>{enDash}</span>
      <span className={style.dash}>{enDash}</span>
    </>
  );
}
