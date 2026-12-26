import { CustomField, Day } from 'ontime-types';
import { MILLIS_PER_MINUTE, MILLIS_PER_SECOND, findCustomFieldOption } from 'ontime-utils';
import { CSSProperties, RefObject, SyntheticEvent, memo } from 'react';

import DelayIndicator from '../../../common/components/delay-indicator/DelayIndicator';
import { useLongPress } from '../../../common/hooks/useLongPress';
import { useIsLive } from '../../../common/hooks/useSocket';
import { cx, getAccessibleColour } from '../../../common/utils/styleUtils';
import { formatDuration, formatScheduleTime, useTimeUntilExpectedStart } from '../../../common/utils/time';
import { useTranslation } from '../../../translation/TranslationProvider';
import RunningTime from '../../../views/common/running-time/RunningTime';
import SuperscriptPeriod from '../../../views/common/superscript-time/SuperscriptPeriod';
import type { EditEvent, Subscribed } from '../operator.types';

import style from './OperatorEvent.module.scss';

interface OperatorEventProps {
  id: string;
  colour: string;
  cue: string;
  main: string;
  secondary: string;
  timeStart: number;
  duration: number;
  delay: number;
  dayOffset: Day;
  isLinkedToLoaded: boolean;
  isSelected: boolean;
  isPast: boolean;
  groupColour?: string;
  selectedRef?: RefObject<HTMLDivElement | null>;
  showStart: boolean;
  subscribed: Subscribed;
  totalGap: number;
  overlapPush: number;
  onLongPress: (event: EditEvent) => void;
}

export default memo(OperatorEvent);
function OperatorEvent({
  id,
  colour,
  cue,
  main,
  secondary,
  timeStart,
  duration,
  delay,
  dayOffset,
  isLinkedToLoaded,
  isSelected,
  isPast,
  groupColour,
  selectedRef,
  showStart,
  subscribed,
  totalGap,
  overlapPush,
  onLongPress,
}: OperatorEventProps) {
  /**
   * gather behaviour for long press and context menu
   */
  const handleLongPress = (event?: SyntheticEvent) => {
    // prevent default if the event is cancelable to avoid browser intervention warnings
    if (event && event.cancelable) {
      event.preventDefault();
    }
    if (subscribed) {
      onLongPress({ id, cue, subscriptions: subscribed });
    }
  };

  const isLive = useIsLive() && isSelected;
  const mouseHandlers = useLongPress(handleLongPress);
  const cueColours = colour && getAccessibleColour(colour);

  const operatorClasses = cx([
    style.event,
    groupColour && style.grouped,
    isLive && style.running,
    isPast && style.past,
  ]);

  const hasFields = subscribed.some((field) => field.value);
  const columnCount = subscribed.length ? Math.min(subscribed.length, 4) : 0;
  const fieldGridStyle =
    columnCount > 0
      ? ({
          gridTemplateColumns: `repeat(${columnCount}, minmax(min(12rem, 100%), 1fr))`,
        } satisfies CSSProperties)
      : undefined;

  return (
    <div
      className={operatorClasses}
      data-testid={cue}
      ref={selectedRef}
      onContextMenu={handleLongPress}
      style={groupColour ? ({ '--group-colour': groupColour } as CSSProperties) : undefined}
      {...mouseHandlers}
    >
      {groupColour && <div className={style.groupRail} />}
      <div className={style.binder} style={{ ...cueColours }}>
        <span className={style.cue}>{cue}</span>
      </div>

      <span className={style.mainField}>
        {showStart && <SuperscriptPeriod className={style.plannedStart} time={formatScheduleTime(timeStart)} />}
        {main}
      </span>
      <span className={style.secondaryField}>{secondary}</span>
      <OperatorEventSchedule
        timeStart={timeStart}
        isPast={isPast}
        isSelected={isSelected}
        isLive={isLive}
        delay={delay}
        dayOffset={dayOffset}
        totalGap={totalGap}
        overlapPush={overlapPush}
        isLinkedToLoaded={isLinkedToLoaded}
      />
      <span className={style.runningTime}>
        <DelayIndicator delayValue={delay} />
        <RunningTime className={cx([isSelected && style.muted])} value={duration} hideLeadingZero />
      </span>

      <div className={cx([style.fields, hasFields && style.fieldsWithContent])} style={fieldGridStyle}>
        {subscribed.map((field) => {
          if (!field.value) {
            return <div key={field.id} />;
          }
          return (
            <div key={field.id}>
              <span
                className={cx([style.field, !field.colour && style.noColour])}
                style={{ backgroundColor: field.colour }}
              >
                {field.label}
              </span>
              <FieldValue field={field.field} value={field.value} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface OperatorEventScheduleProps {
  timeStart: number;
  isPast: boolean;
  isSelected: boolean;
  isLive: boolean;
  delay: number;
  dayOffset: Day;
  totalGap: number;
  overlapPush: number;
  isLinkedToLoaded: boolean;
}
function OperatorEventSchedule({
  timeStart,
  isPast,
  isSelected,
  isLive,
  delay,
  dayOffset,
  totalGap,
  overlapPush,
  isLinkedToLoaded,
}: OperatorEventScheduleProps) {
  const { getLocalizedString } = useTranslation();

  if (isPast) {
    return (
      <span className={cx([style.timeUntil, style.done])}>{getLocalizedString('timeline.done').toUpperCase()}</span>
    );
  }

  if (isSelected) {
    return (
      <span className={cx([style.timeUntil, isLive && style.live])}>
        {getLocalizedString(isLive ? 'timeline.live' : 'countdown.loaded').toUpperCase()}
      </span>
    );
  }

  return (
    <TimeUntil
      timeStart={timeStart}
      delay={delay}
      dayOffset={dayOffset}
      totalGap={totalGap}
      overlapPush={overlapPush}
      isLinkedToLoaded={isLinkedToLoaded}
    />
  );
}

interface TimeUntilProps {
  timeStart: number;
  delay: number;
  dayOffset: Day;
  totalGap: number;
  overlapPush: number;
  isLinkedToLoaded: boolean;
}
function TimeUntil({ timeStart, delay, dayOffset, totalGap, overlapPush, isLinkedToLoaded }: TimeUntilProps) {
  const { getLocalizedString } = useTranslation();
  // we isolate this to avoid unnecessary re-renders
  const timeUntil = useTimeUntilExpectedStart(
    { timeStart, delay, dayOffset },
    { totalGap, overlapPush, isLinkedToLoaded },
  );

  const isDue = timeUntil < MILLIS_PER_SECOND;
  const timeUntilString = isDue
    ? getLocalizedString('timeline.due').toUpperCase()
    : formatDuration(Math.abs(timeUntil), timeUntil > 2 * MILLIS_PER_MINUTE);

  return (
    <span className={cx([style.timeUntil, isDue && style.due])} data-testid='time-until'>
      {timeUntilString}
    </span>
  );
}

/**
 * Every value keeps the field colour like the other fields, an option adds a marker in its own colour
 */
function FieldValue({ field, value }: { field: CustomField; value: string }) {
  const optionColour = findCustomFieldOption(field, value)?.colour;
  return (
    <span className={style.value} style={{ color: field.colour }}>
      {optionColour && <span className={style.optionMarker} style={{ backgroundColor: optionColour }} />}
      {value}
    </span>
  );
}
