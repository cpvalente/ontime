import { MaybeNumber, TimeField, TimeStrategy } from 'ontime-types';
import { dayInMs } from 'ontime-utils';
import { memo } from 'react';
import { IoLink, IoLockClosed, IoLockOpenOutline, IoUnlink } from 'react-icons/io5';

import IconButton from '../../../common/components/buttons/IconButton';
import * as Editor from '../../../common/components/editor-utils/EditorUtils';
import TimeInput from '../../../common/components/input/time-input/TimeInput';
import { getStrategyNote } from '../../../common/components/input/time-input/timeInput.utils';
import Tooltip from '../../../common/components/tooltip/Tooltip';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { multipleLabel } from '../entry-editor/entryEditor.utils';
import TimeInputGroup from './TimeInputGroup';

import style from './TimeInputFlow.module.scss';

interface TimeInputFlowProps {
  eventId: string;
  /** values are undefined when they stand for several events which differ */
  timeStart: number | undefined;
  timeEnd: number | undefined;
  duration: number | undefined;
  timeStrategy: TimeStrategy | undefined;
  linkStart: boolean | undefined;
  delay: number | undefined;
}

export default memo(TimeInputFlow);
function TimeInputFlow({ eventId, timeStart, timeEnd, duration, timeStrategy, linkStart, delay }: TimeInputFlowProps) {
  const { updateEntry, updateTimer } = useEntryActionsContext();

  // In sync with EventEditorTimes
  const handleSubmit = (field: TimeField, value: number) => {
    updateTimer(eventId, field, value);
  };

  const handleClear = (field: TimeField) => {
    updateTimer(eventId, field, null);
  };

  // several events which differ cannot be typed in
  const getNote = (field: TimeField) => (value: MaybeNumber) => {
    if (timeStart === undefined || duration === undefined || timeStrategy === undefined) return null;
    return getStrategyNote({ timeStart, duration, timeStrategy }, field, value);
  };

  const handleChangeStrategy = (timeStrategy: TimeStrategy) => {
    updateEntry({ id: eventId, timeStrategy });
  };

  const handleLink = (doLink: boolean) => {
    updateEntry({ id: eventId, linkStart: doLink });
  };

  const isOverMidnight = timeStart !== undefined && duration !== undefined && timeStart + duration > dayInMs;
  const hasDelay = Boolean(delay);
  const isLockedEnd = timeStrategy === TimeStrategy.LockEnd;
  const isLockedDuration = timeStrategy === TimeStrategy.LockDuration;

  return (
    <>
      <div className={style.inputWrapper}>
        <Editor.Label htmlFor='timeStart'>Start</Editor.Label>
        <TimeInputGroup hasDelay={hasDelay}>
          <TimeInput
            id='timeStart'
            name='timeStart'
            submitHandler={handleSubmit}
            onClear={handleClear}
            time={timeStart ?? null}
            placeholder={multipleLabel}
            align='left'
            className={linkStart ? style.worked : undefined}
            shouldFormat
          />
          <Tooltip
            text='Link start to previous end'
            onClick={() => handleLink(!linkStart)}
            render={<IconButton variant='subtle-white' className={linkStart ? style.active : style.inactive} />}
          >
            <span className={style.fourtyfive}>{linkStart ? <IoLink /> : <IoUnlink />}</span>
          </Tooltip>
        </TimeInputGroup>
      </div>

      <div className={style.inputWrapper}>
        <Editor.Label htmlFor='timeEnd'>End</Editor.Label>
        <TimeInputGroup hasDelay={hasDelay}>
          <TimeInput
            id='timeEnd'
            name='timeEnd'
            submitHandler={handleSubmit}
            onClear={handleClear}
            getNote={getNote('timeEnd')}
            time={timeEnd ?? null}
            placeholder={multipleLabel}
            align='left'
            className={isLockedDuration ? style.worked : undefined}
            shouldFormat
          />
          <Tooltip
            text='Lock end'
            render={<IconButton variant='subtle-white' className={isLockedEnd ? style.active : style.inactive} />}
            onClick={() => handleChangeStrategy(TimeStrategy.LockEnd)}
            data-testid='lock__end'
          >
            {isLockedEnd ? <IoLockClosed /> : <IoLockOpenOutline />}
          </Tooltip>
        </TimeInputGroup>
      </div>

      <div className={style.inputWrapper}>
        <Editor.Label htmlFor='duration'>Duration</Editor.Label>
        <TimeInputGroup hasDelay={hasDelay}>
          <TimeInput
            id='duration'
            name='duration'
            submitHandler={handleSubmit}
            onClear={handleClear}
            getNote={getNote('duration')}
            time={duration ?? null}
            placeholder={multipleLabel}
            align='left'
            className={isLockedEnd ? style.worked : undefined}
          />
          <Tooltip
            text='Lock duration'
            render={<IconButton variant='subtle-white' className={isLockedDuration ? style.active : style.inactive} />}
            onClick={() => handleChangeStrategy(TimeStrategy.LockDuration)}
            data-testid='lock__duration'
          >
            {isLockedDuration ? <IoLockClosed /> : <IoLockOpenOutline />}
          </Tooltip>
        </TimeInputGroup>
      </div>

      {isOverMidnight && (
        <span className={style.warningText} data-testid='event-warning'>
          Over midnight
        </span>
      )}
    </>
  );
}
