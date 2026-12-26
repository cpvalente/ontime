import { EndAction, OntimeEvent, TimerType } from 'ontime-types';
import { getDelayedEnd, resolvePhaseThresholds } from 'ontime-utils';

import * as Editor from '../../../../common/components/editor-utils/EditorUtils';
import Select from '../../../../common/components/select/Select';
import Switch from '../../../../common/components/switch/Switch';
import Tooltip from '../../../../common/components/tooltip/Tooltip';
import useSettings from '../../../../common/hooks-query/useSettings';
import { millisToDelayString } from '../../../../common/utils/dateConfig';
import { cx } from '../../../../common/utils/styleUtils';
import { formatTime, normaliseWallClock } from '../../../../common/utils/time';
import TimeInputFlow from '../../time-input-flow/TimeInputFlow';
import {
  PhaseThresholdIssue,
  getPhaseThresholdIssue,
  getSharedValue,
  getSwitchLabel,
  multipleLabel,
} from '../entryEditor.utils';
import type { EventEditorSubmit } from '../EventEditor';
import EditorSection from './EditorSection';
import PhaseOverrideInput from './PhaseOverrideInput';

import style from '../EntryEditor.module.scss';

interface EventEditorTimesProps {
  events: OntimeEvent[];
  handleSubmit: EventEditorSubmit;
}

const phaseIssueLabel: Record<PhaseThresholdIssue, string> = {
  'warning-exceeds-duration': 'Warning covers the whole event',
  'danger-exceeds-warning': 'Danger is above warning',
};

export default function EventEditorTimes({ events, handleSubmit }: EventEditorTimesProps) {
  const { data: settings } = useSettings();
  const endAction = getSharedValue(events, (event) => event.endAction);
  const timerType = getSharedValue(events, (event) => event.timerType);
  const countToEnd = getSharedValue(events, (event) => event.countToEnd);

  // an inherited percentage gives each event its own time
  const thresholds = events.map((event) => resolvePhaseThresholds(event, settings.phaseThresholds));
  const phaseIssues = events.map((event, index) => {
    // views only show phases on count down timers, see getShowModifiers()
    const showsPhases = event.timerType === TimerType.CountDown || event.countToEnd;
    return showsPhases ? getPhaseThresholdIssue(thresholds[index], event.duration) : null;
  });
  const phaseIssue = getSharedValue(phaseIssues, (issue) => issue);
  const delayLabel = getSharedValue(events, getDelayLabel);

  return (
    <>
      <EditorSection title='Time'>
        <div className={style.row3}>
          {/* a schedule belongs to one event */}
          <fieldset className={style.singleOnly} disabled={events.length > 1}>
            <TimeInputFlow
              eventId={events[0].id}
              timeStart={getSharedValue(events, (event) => event.timeStart)}
              timeEnd={getSharedValue(events, (event) => event.timeEnd)}
              duration={getSharedValue(events, (event) => event.duration)}
              timeStrategy={getSharedValue(events, (event) => event.timeStrategy)}
              linkStart={getSharedValue(events, (event) => event.linkStart)}
              delay={getSharedValue(events, (event) => event.delay)}
              showLabels
            />
          </fieldset>
        </div>
        {delayLabel && <div className={style.delayLabel}>{delayLabel}</div>}
        <div className={style.row3}>
          <div>
            <Editor.Label htmlFor='endAction'>When it ends</Editor.Label>
            <Select
              id='endAction'
              fluid
              value={endAction ?? null}
              placeholder={multipleLabel}
              onValueChange={(value: EndAction | null) => {
                if (value === null) return;
                handleSubmit('endAction', value);
              }}
              options={[
                { value: EndAction.None, label: 'None' },
                { value: EndAction.LoadNext, label: 'Load next event' },
                { value: EndAction.PlayNext, label: 'Play next event' },
              ]}
            />
          </div>
          <div>
            <Editor.Label htmlFor='countToEnd'>Count to end</Editor.Label>
            <Editor.Label className={style.switchLabel}>
              <Switch
                id='countToEnd'
                checked={countToEnd ?? false}
                indeterminate={countToEnd === undefined}
                onCheckedChange={(value) => handleSubmit('countToEnd', value)}
              />
              {getSwitchLabel(countToEnd)}
            </Editor.Label>
          </div>
        </div>
      </EditorSection>

      <EditorSection
        title={
          <Tooltip
            text='Changes how the timer is displayed in different views. It is not reflected in the rundown'
            render={<span />}
          >
            Screens
          </Tooltip>
        }
      >
        <div className={cx([style.row3, style.screens])}>
          <div>
            <Editor.Label htmlFor='timerType'>Timer type</Editor.Label>
            <Select
              id='timerType'
              fluid
              value={timerType ?? null}
              placeholder={multipleLabel}
              onValueChange={(value: TimerType | null) => {
                if (value === null) return;
                handleSubmit('timerType', value);
              }}
              options={[
                { value: TimerType.CountDown, label: 'Count down' },
                { value: TimerType.CountUp, label: 'Count up' },
                { value: TimerType.Clock, label: 'Clock' },
                { value: TimerType.None, label: 'None' },
              ]}
            />
          </div>
          <PhaseOverrideInput
            field='timeWarning'
            label='Warning'
            value={getSharedValue(events, (event) => event.timeWarning)}
            resolved={getSharedValue(thresholds, (threshold) => threshold.timeWarning)}
            submitHandler={handleSubmit}
          />
          <PhaseOverrideInput
            field='timeDanger'
            label='Danger'
            value={getSharedValue(events, (event) => event.timeDanger)}
            resolved={getSharedValue(thresholds, (threshold) => threshold.timeDanger)}
            submitHandler={handleSubmit}
          />
        </div>
        <div className={style.phaseIssue} role='status'>
          {phaseIssue ? phaseIssueLabel[phaseIssue] : null}
        </div>
      </EditorSection>
    </>
  );
}

function getDelayLabel({ timeStart, timeEnd, delay, countToEnd }: OntimeEvent): string {
  if (delay === 0) return '';
  const delayedStart = normaliseWallClock(timeStart + delay);
  const delayedEnd = normaliseWallClock(getDelayedEnd({ timeEnd, delay, countToEnd }));
  return `Event is ${millisToDelayString(delay, 'expanded')}. New schedule ${formatTime(delayedStart)} → ${formatTime(delayedEnd)}`;
}
