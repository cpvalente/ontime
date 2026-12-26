import { CSSProperties } from 'react';

import './SuperscriptTime.scss';

interface SuperscriptTimeProps {
  time: string;
  className?: string;
  style?: CSSProperties;
}

/**
 * When the timer includes seconds, we want to split it from the rest
 */
export function getTimerParts(time: string) {
  const [, mainTime, seconds] = time.match(/^(\d{1,2}\D\d{2})(\D\d{2})$/) ?? [];
  return seconds ? [mainTime, seconds] : [time, ''];
}

/**
 * Receives a time string and formats it with a subscript or superscript
 * @example 12:00 AM -> AM becomes a superscript
 * @example 12:00:10 -> the seconds become a subscript
 */
export default function SuperscriptTime({ time, className, style }: SuperscriptTimeProps) {
  // we assume anything after space is a period tag
  const [timeString, period] = time.split(' ');
  const [mainTime, subscript] = getTimerParts(timeString);

  return (
    <div className={className} style={style}>
      {mainTime}
      {subscript && <span className='subscript'>{subscript}</span>}
      {period && <sup className='period'>{period}</sup>}
    </div>
  );
}
