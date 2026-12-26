import { CustomField, Day } from 'ontime-types';
import { MILLIS_PER_MINUTE, findCustomFieldOption } from 'ontime-utils';
import { CSSProperties, RefObject, SyntheticEvent, memo } from 'react';

import DelayIndicator from '../../../common/components/delay-indicator/DelayIndicator';
import { useLongPress } from '../../../common/hooks/useLongPress';
import { useIsLive } from '../../../common/hooks/useSocket';
import { getEventStatus } from '../../../common/utils/eventStatus';
import { cx, getAccessibleColour } from '../../../common/utils/styleUtils';
import { formatDuration } from '../../../common/utils/time';
import { useTranslation } from '../../../translation/TranslationProvider';
import EventTimes from '../../../views/common/event-times/EventTimes';
import { getPlannedTimes } from '../../../views/common/event-times/eventTimes.utils';
import TimeUntil from '../../../views/common/time-until/TimeUntil';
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
  selectedRef?: RefObject<HTMLDivElement | null>;
  showStart: boolean;
  subscribed: Subscribed;
  totalGap: number;
  overlapPush: number;
  onLongPress?: (event: EditEvent) => void;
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
    onLongPress?.({ id, cue, title: main, subscriptions: subscribed });
  };

  const isLive = useIsLive() && isSelected;
  const mouseHandlers = useLongPress(handleLongPress);
  const cueColours = colour && getAccessibleColour(colour);

  const filledFields = subscribed.filter((field) => field.value).length;
  // a phone fits two columns of what is filled, larger screens keep every field in the same place
  const fieldColumns = {
    '--columns-small': Math.min(filledFields, 2),
    '--columns': Math.min(subscribed.length, 4),
  } as CSSProperties;

  return (
    <div
      className={cx([style.event, onLongPress && style.editable, isLive && style.running, isPast && style.past])}
      data-testid={cue}
      ref={selectedRef}
      onContextMenu={handleLongPress}
      {...mouseHandlers}
    >
      <div className={style.cue} style={{ ...cueColours }}>
        {cue}
      </div>

      <div className={style.main}>
        {showStart && (
          <span className={style.plannedStart}>
            <EventTimes
              times={getPlannedTimes({ timeStart, timeEnd: timeStart + duration, delay, countToEnd: false })}
              showExpected={false}
              startOnly
              classNames={timeClassNames}
            />
          </span>
        )}
        <span className={style.mainField}>{main}</span>
      </div>
      {secondary && <span className={style.secondaryField}>{secondary}</span>}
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
      <span className={style.duration}>
        <DelayIndicator delayValue={delay} />
        {formatDuration(duration, duration >= 10 * MILLIS_PER_MINUTE)}
      </span>

      {filledFields > 0 && (
        <div className={style.fields} style={fieldColumns}>
          {subscribed.map((field) => {
            if (!field.value) {
              return <div key={field.id} className={style.emptyField} />;
            }
            return (
              <div key={field.id}>
                <div className={style.field}>
                  {field.colour && <span className={style.marker} style={{ backgroundColor: field.colour }} />}
                  {field.label}
                </div>
                <FieldValue field={field.field} value={field.value} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const timeClassNames = { replaced: style.replaced, delay: style.delay, over: '', under: '' };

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

  const status = getEventStatus({ isPast, isLoaded: isSelected, isLive });

  if (status === 'done') {
    return <span className={cx([style.timeUntil, style.done])}>{getLocalizedString('timeline.done')}</span>;
  }

  if (status !== 'future') {
    return (
      <span className={cx([style.timeUntil, status === 'live' && style.live])}>
        {getLocalizedString(status === 'live' ? 'timeline.live' : 'countdown.loaded')}
      </span>
    );
  }

  return (
    <TimeUntil
      event={{ timeStart, delay, dayOffset, totalGap, overlapPush, isLinkedToLoaded }}
      className={style.timeUntil}
      dueClassName={style.due}
      data-testid='time-until'
    />
  );
}

/** An option adds a marker in its own colour */
function FieldValue({ field, value }: { field: CustomField; value: string }) {
  const optionColour = findCustomFieldOption(field, value)?.colour;
  return (
    <div className={style.value}>
      {optionColour && <span className={style.marker} style={{ backgroundColor: optionColour }} />}
      {value}
    </div>
  );
}
