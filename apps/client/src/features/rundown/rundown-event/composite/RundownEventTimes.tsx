import { EntryId, MaybeNumber, TimeField, TimeStrategy } from 'ontime-types';
import { PropsWithChildren, memo } from 'react';
import { IoLink, IoLockClosed, IoLockOpenOutline, IoUnlink } from 'react-icons/io5';

import TimeInput from '../../../../common/components/input/time-input/TimeInput';
import { getStrategyNote } from '../../../../common/components/input/time-input/timeInput.utils';
import Tooltip from '../../../../common/components/tooltip/Tooltip';
import { useEntryActionsContext } from '../../../../common/context/EntryActionsContext';
import { cx } from '../../../../common/utils/styleUtils';
import { formatDuration } from '../../../../common/utils/time';
import { formatDelayedStart, formatRowTime } from '../rundownEvent.utils';

import fieldStyle from '../../common/RowField.module.scss';
import style from './RundownEventTimes.module.scss';

interface RundownEventTimesProps {
  eventId: EntryId;
  timeStart: number;
  timeEnd: number;
  duration: number;
  timeStrategy: TimeStrategy;
  linkStart: boolean;
  delay: number;
  isEditing: boolean;
}

/**
 * Start, end and duration of a row: the times which the user set stand out from the ones Ontime works out
 * Typing a time sets it, as in TimeInputFlow and the cuesheet
 */
export default memo(RundownEventTimes);
function RundownEventTimes({
  eventId,
  timeStart,
  timeEnd,
  duration,
  timeStrategy,
  linkStart,
  delay,
  isEditing,
}: RundownEventTimesProps) {
  const { updateEntry, updateTimer } = useEntryActionsContext();
  const isLockedEnd = timeStrategy === TimeStrategy.LockEnd;
  const isLockedDuration = timeStrategy === TimeStrategy.LockDuration;

  const submit = (field: TimeField, value: MaybeNumber) => updateTimer(eventId, field, value);
  const getNote = (field: TimeField, value: MaybeNumber) =>
    getStrategyNote({ timeStart, duration, timeStrategy }, field, value);

  return (
    <>
      <TimeCell
        field='timeStart'
        label='Start'
        time={timeStart}
        display={formatRowTime(timeStart)}
        isSet={!linkStart}
        isEditing={isEditing}
        submit={submit}
        getNote={getNote}
      >
        {delay !== 0 && (
          <span className={delay < 0 ? style.ahead : style.delayed}>
            <span className={style.srOnly}>New start </span>
            {formatDelayedStart(timeStart, delay)}
          </span>
        )}
        {isEditing && (
          <RowToggle
            label='Link start to previous end'
            isActive={linkStart}
            onClick={() => updateEntry({ id: eventId, linkStart: !linkStart })}
          >
            {linkStart ? <IoLink /> : <IoUnlink />}
          </RowToggle>
        )}
      </TimeCell>
      <TimeCell
        field='timeEnd'
        label='End'
        time={timeEnd}
        display={formatRowTime(timeEnd)}
        isSet={isLockedEnd}
        isEditing={isEditing}
        submit={submit}
        getNote={getNote}
      >
        {isEditing && (
          <RowToggle
            label='Lock end'
            isActive={isLockedEnd}
            onClick={() => updateEntry({ id: eventId, timeStrategy: TimeStrategy.LockEnd })}
            testId='lock__end'
          >
            {isLockedEnd ? <IoLockClosed /> : <IoLockOpenOutline />}
          </RowToggle>
        )}
      </TimeCell>
      <TimeCell
        field='duration'
        label='Duration'
        time={duration}
        display={formatDuration(duration, false)}
        isSet={isLockedDuration}
        isEditing={isEditing}
        submit={submit}
        getNote={getNote}
      >
        {isEditing && (
          <RowToggle
            label='Lock duration'
            isActive={isLockedDuration}
            onClick={() => updateEntry({ id: eventId, timeStrategy: TimeStrategy.LockDuration })}
            testId='lock__duration'
          >
            {isLockedDuration ? <IoLockClosed /> : <IoLockOpenOutline />}
          </RowToggle>
        )}
      </TimeCell>
    </>
  );
}

interface TimeCellProps {
  field: TimeField;
  label: string;
  time: number;
  display: string;
  isSet: boolean;
  isEditing: boolean;
  submit: (field: TimeField, value: MaybeNumber) => void;
  getNote: (field: TimeField, value: MaybeNumber) => string | null;
}

/** A time, with what belongs to it underneath */
function TimeCell({
  field,
  label,
  time,
  display,
  isSet,
  isEditing,
  submit,
  getNote,
  children,
}: PropsWithChildren<TimeCellProps>) {
  return (
    <div className={style.cell}>
      <span
        className={cx([fieldStyle.time, isEditing && fieldStyle.editingTime, isSet ? style.set : style.worked])}
        data-field={field}
        data-testid={isEditing ? undefined : `time-input-${field}`}
      >
        <span className={cx([fieldStyle.value, style.display])}>{display}</span>
        {isEditing && (
          <TimeInput
            name={field}
            submitHandler={submit}
            onClear={() => submit(field, null)}
            getNote={(value) => getNote(field, value)}
            time={time}
            placeholder={label}
            align='left'
            shouldFormat={field !== 'duration'}
            className={fieldStyle.timeField}
          />
        )}
      </span>
      <span className={style.below}>{children}</span>
    </div>
  );
}

interface RowToggleProps {
  label: string;
  isActive: boolean;
  onClick: () => void;
  testId?: string;
}

function RowToggle({ label, isActive, onClick, testId, children }: PropsWithChildren<RowToggleProps>) {
  return (
    <Tooltip
      text={label}
      onClick={onClick}
      render={<button type='button' className={cx([style.toggle, isActive && style.active])} />}
      aria-label={label}
      aria-pressed={isActive}
      data-testid={testId}
    >
      {children}
    </Tooltip>
  );
}
