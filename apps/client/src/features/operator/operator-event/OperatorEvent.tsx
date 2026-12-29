import { CustomField, Day, EntryCustomFields } from 'ontime-types';
import { MILLIS_PER_MINUTE, findCustomFieldOption } from 'ontime-utils';
import { CSSProperties, RefObject, SyntheticEvent, memo } from 'react';

import DelayIndicator from '../../../common/components/delay-indicator/DelayIndicator';
import { useLongPress } from '../../../common/hooks/useLongPress';
import { useIsLive } from '../../../common/hooks/useSocket';
import { EventStatus, getEventStatus } from '../../../common/utils/eventStatus';
import { cx, getAccessibleColour } from '../../../common/utils/styleUtils';
import { formatDuration } from '../../../common/utils/time';
import { useTranslation } from '../../../translation/TranslationProvider';
import ExpectedEventTimes from '../../../views/common/event-times/ExpectedEventTimes';
import TranslatedTimeSpan from '../../../views/common/time-span/TranslatedTimeSpan';
import TimeUntil from '../../../views/common/time-until/TimeUntil';
import type { EditEvent } from '../operator.types';
import { getSubscribedData } from '../operator.utils';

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
  custom: EntryCustomFields;
  /** needs a stable reference, like the custom values, so that only the events which change render */
  subscribedFields: CustomField[];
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
  custom,
  subscribedFields,
  totalGap,
  overlapPush,
  onLongPress,
}: OperatorEventProps) {
  const subscribed = getSubscribedData(custom, subscribedFields);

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

  const isLive = useIsLive();
  const status = getEventStatus({ isPast, isLoaded: isSelected, isLive });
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
      className={cx([
        style.event,
        onLongPress && style.editable,
        status === 'live' && style.running,
        status === 'done' && style.past,
      ])}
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
            <ExpectedEventTimes
              event={{
                timeStart,
                duration,
                delay,
                dayOffset,
                totalGap,
                overlapPush,
                isLinkedToLoaded,
                isLoaded: isSelected,
                countToEnd: false,
              }}
              status={status}
              startOnly
              hidePlanned
              classNames={timeClassNames}
            />
          </span>
        )}
        <span className={style.mainField}>{main}</span>
      </div>
      {secondary && <span className={style.secondaryField}>{secondary}</span>}
      <OperatorEventSchedule
        status={status}
        timeStart={timeStart}
        delay={delay}
        dayOffset={dayOffset}
        totalGap={totalGap}
        overlapPush={overlapPush}
        isLinkedToLoaded={isLinkedToLoaded}
      />
      <span className={style.duration}>
        <DelayIndicator delayValue={delay} />
        <TranslatedTimeSpan text={formatDuration(duration, duration >= 10 * MILLIS_PER_MINUTE)} />
      </span>

      {filledFields > 0 && (
        <div className={style.fields} style={fieldColumns}>
          {subscribed.map((field) => {
            if (!field.value) {
              return <div key={field.id} className={style.emptyField} />;
            }
            return (
              <div key={field.id} className={style.fieldPanel} style={{ borderLeftColor: field.colour || undefined }}>
                <div className={style.field}>{field.label}</div>
                <FieldValue field={field.field} value={field.value} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const timeClassNames = { delay: style.delay, over: style.delay, under: style.ahead };

interface OperatorEventScheduleProps {
  status: EventStatus;
  timeStart: number;
  delay: number;
  dayOffset: Day;
  totalGap: number;
  overlapPush: number;
  isLinkedToLoaded: boolean;
}
function OperatorEventSchedule({
  status,
  timeStart,
  delay,
  dayOffset,
  totalGap,
  overlapPush,
  isLinkedToLoaded,
}: OperatorEventScheduleProps) {
  const { getLocalizedString } = useTranslation();

  if (status === 'done') {
    return <span className={style.timeUntil}>{getLocalizedString('timeline.done')}</span>;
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

function FieldValue({ field, value }: { field: CustomField; value: string }) {
  const optionColour = findCustomFieldOption(field, value)?.colour;
  return (
    <div className={style.value}>
      {optionColour && <span className={style.marker} style={{ backgroundColor: optionColour }} />}
      {value}
    </div>
  );
}
