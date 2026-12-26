/**
 * encapsulate logic related to showing a time of day in the schedule
 */

import { MaybeNumber } from 'ontime-types';

import { formatScheduleTime } from '../../../common/utils/time';
import SuperscriptTime from '../superscript-time/SuperscriptTime';

interface ClockTimeProps {
  value: MaybeNumber;
  className?: string;
}

export default function ClockTime({ value, className }: ClockTimeProps) {
  return <SuperscriptTime className={className} time={formatScheduleTime(value)} />;
}
