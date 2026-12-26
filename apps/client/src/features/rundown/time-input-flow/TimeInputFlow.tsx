import { TimeField, TimeStrategy } from 'ontime-types';
import { dayInMs } from 'ontime-utils';
import { memo } from 'react';
import { IoAlertCircleOutline, IoLink, IoLockClosed, IoLockOpenOutline, IoUnlink } from 'react-icons/io5';

import IconButton from '../../../common/components/buttons/IconButton';
import * as Editor from '../../../common/components/editor-utils/EditorUtils';
import TimeInput from '../../../common/components/input/time-input/TimeInput';
import Tooltip from '../../../common/components/tooltip/Tooltip';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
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
  showLabels?: boolean;
  showWarnings?: boolean;
}

export default memo(TimeInputFlow);
function TimeInputFlow({
  eventId,
  timeStart,
  timeEnd,
  duration,
  timeStrategy,
  linkStart,
  delay,
  showLabels,
  showWarnings = true,
}: TimeInputFlowProps) {
  const { updateEntry, updateTimer } = useEntryActionsContext();

  // In sync with EventEditorTimes
  const handleSubmit = (field: TimeField, value: string) => {
    updateTimer(eventId, field, value);
  };

  const handleChangeStrategy = (timeStrategy: TimeStrategy) => {
    updateEntry({ id: eventId, timeStrategy });
  };

  const handleLink = (doLink: boolean) => {
    updateEntry({ id: eventId, linkStart: doLink });
  };

  const warnings = [];
  if (timeStart !== undefined && duration !== undefined && timeStart + duration > dayInMs) {
    warnings.push('Over midnight');
  }

  const hasDelay = Boolean(delay);
  const isLockedEnd = timeStrategy === TimeStrategy.LockEnd;
  const isLockedDuration = timeStrategy === TimeStrategy.LockDuration;

  return (
    <>
      <div className={style.inputWrapper}>
        {showLabels ? (
          <Editor.Label htmlFor='timeStart'>Start</Editor.Label>
        ) : (
          <Editor.Label className={style.hoverLabel}>Start</Editor.Label>
        )}
        <TimeInputGroup hasDelay={hasDelay} filled={showLabels}>
          <TimeInput
            id={showLabels ? 'timeStart' : undefined}
            name='timeStart'
            submitHandler={handleSubmit}
            time={timeStart ?? null}
            placeholder={showLabels ? 'Multiple' : 'Start'}
            align='left'
            disabled={linkStart}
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
        {showLabels ? (
          <Editor.Label htmlFor='timeEnd'>End</Editor.Label>
        ) : (
          <Editor.Label className={style.hoverLabel}>End</Editor.Label>
        )}
        <TimeInputGroup hasDelay={hasDelay} filled={showLabels}>
          <TimeInput
            id={showLabels ? 'timeEnd' : undefined}
            name='timeEnd'
            submitHandler={handleSubmit}
            time={timeEnd ?? null}
            placeholder={showLabels ? 'Multiple' : 'End'}
            align='left'
            disabled={isLockedDuration}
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
        {showLabels ? (
          <Editor.Label htmlFor='duration'>Duration</Editor.Label>
        ) : (
          <Editor.Label className={style.hoverLabel}>Duration</Editor.Label>
        )}
        <TimeInputGroup hasDelay={hasDelay} filled={showLabels}>
          <TimeInput
            id={showLabels ? 'duration' : undefined}
            name='duration'
            submitHandler={handleSubmit}
            time={duration ?? null}
            placeholder={showLabels ? 'Multiple' : 'Duration'}
            align='left'
            disabled={isLockedEnd}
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

      {showWarnings &&
        (warnings.length > 0 ? (
          <Tooltip
            text={warnings.join(' - ')}
            className={showLabels ? style.warningText : style.timerNote}
            data-testid='event-warning'
            render={<span />}
          >
            {showLabels ? warnings.join(' - ') : <IoAlertCircleOutline />}
          </Tooltip>
        ) : (
          !showLabels && <span className={`${style.timerNote} ${style.timerNotePlaceholder}`} aria-hidden='true' />
        ))}
    </>
  );
}
