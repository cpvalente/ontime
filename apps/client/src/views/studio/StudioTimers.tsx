import { Playback, TimerPhase } from 'ontime-types';
import { millisToString, removeLeadingZero } from 'ontime-utils';

import { useLoadedRundown } from '../../common/hooks-query/useLoadedRundown';
import { useAuxTimersName, useAuxTimersTime, useIsLive, useStudioTimersSocket } from '../../common/hooks/useSocket';
import { getAuxTimerLabel } from '../../common/utils/auxTimerUtils';
import { getOffsetState } from '../../common/utils/offset';
import { cx } from '../../common/utils/styleUtils';
import { useTranslation } from '../../translation/TranslationProvider';
import { getMainText, getPropertyValue } from '../common/viewUtils';
import { useStudioOptions } from './studio.options';
import { getFormattedEventData, getFormattedScheduleTimes } from './studioTimers.utils';

import './StudioTimers.scss';

export default function StudioTimers() {
  const { getLocalizedString } = useTranslation();
  const { mainSource, secondarySource } = useStudioOptions();
  const { eventNow, eventNext, message, time, offset, rundown, expectedRundownEnd } = useStudioTimersSocket();
  const { data: loadedRundown } = useLoadedRundown();

  const schedule = getFormattedScheduleTimes({
    offset: offset,
    actualStart: rundown.actualStart,
    expectedEnd: expectedRundownEnd,
  });
  const event = getFormattedEventData(eventNow, time, mainSource);
  const eventNextTitle = getMainText(eventNext, mainSource) || '-';
  const eventNowSecondary = getPropertyValue(eventNow, secondarySource, loadedRundown.entries);
  const eventNextSecondary = getPropertyValue(eventNext, secondarySource, loadedRundown.entries);
  const formattedTimerMessage = (message.timer.visible && message.timer.text) || '';
  const formattedSecondaryMessage = message.timer.secondarySource === 'secondary' ? message.secondary : '';

  const isLive = useIsLive();
  const offsetState = getOffsetState(offset);

  return (
    <div className='studio__timers'>
      <div className='card' id='card-schedule'>
        <div className='card__row'>
          <div>
            <div className='label'>{getLocalizedString('common.started_at')}</div>
            <div className='runtime-timer'>{schedule.actualStart}</div>
          </div>
          <div>
            <div className='label center'>{getLocalizedString('studio.over_under')}</div>
            <div className={cx(['runtime-timer', 'center', !eventNow && 'muted', offsetState])}>{schedule.offset}</div>
          </div>
          <div>
            <div className='label right'>{getLocalizedString('common.expected_end')}</div>
            <div className='runtime-timer right'>{schedule.expectedEnd}</div>
          </div>
        </div>
      </div>

      <div className='card' id='card-event-now'>
        <div className='card__row card__row--event-text'>
          <div>
            <div className='label'>
              <span className={cx([isLive && 'label--live'])}>{getLocalizedString('common.now')}</span>
            </div>
            <div className='title title--now'>
              <EventColour colour={eventNow?.colour} />
              {event.title}
            </div>
            {eventNowSecondary && <div className='secondary'>{eventNowSecondary}</div>}
          </div>
          <div>
            <div className='label right'>{getLocalizedString('common.next')}</div>
            <div className='title right'>
              <EventColour colour={eventNext?.colour} />
              {eventNextTitle}
            </div>
            {eventNextSecondary && <div className='secondary right'>{eventNextSecondary}</div>}
          </div>
        </div>

        <div className='card__row'>
          <div>
            <div className='label'>{getLocalizedString('common.started_at')}</div>
            <div className='runtime-timer'>{event.startedAt}</div>
          </div>
          <div>
            <div className='label' />
            <div
              className={cx([
                'event-timer',
                time.phase === TimerPhase.Overtime && 'event-timer--finished',
                time.playback === Playback.Pause && 'event-timer--paused',
              ])}
              data-phase={time.phase}
            >
              {event.timer}
            </div>
          </div>
          <div>
            <div className='label right'>{getLocalizedString('common.expected_end')}</div>
            <div className='runtime-timer right'>{event.expectedEnd ?? getLocalizedString('countdown.overtime')}</div>
          </div>
        </div>
      </div>

      <StudioTimersAux />

      <div className='card' id='card-timer-message'>
        <div>
          <div className='label'>{getLocalizedString('common.timer_message')}</div>
          <div className={'extra'}>{formattedTimerMessage}</div>
        </div>
      </div>

      <div className='card' id='card-secondary-message'>
        <div>
          <div className='label'>{getLocalizedString('common.secondary_message')}</div>
          <div className={'extra'}>{formattedSecondaryMessage}</div>
        </div>
      </div>
    </div>
  );
}

function EventColour({ colour }: { colour?: string }) {
  if (!colour) return null;
  return <span className='title__colour' style={{ backgroundColor: colour }} />;
}

function StudioTimersAux() {
  const auxTimer = useAuxTimersTime();
  const auxName = useAuxTimersName();

  return (
    <div className='card' id='card-aux'>
      <div className='card__row'>
        <div>
          <div className='label'>{getAuxTimerLabel(auxName.aux1, 1)}</div>
          <div className='extra'>{removeLeadingZero(millisToString(auxTimer.aux1))}</div>
        </div>

        <div>
          <div className='label center'>{getAuxTimerLabel(auxName.aux2, 2)}</div>
          <div className='extra center'>{removeLeadingZero(millisToString(auxTimer.aux2))}</div>
        </div>

        <div>
          <div className='label right'>{getAuxTimerLabel(auxName.aux3, 3)}</div>
          <div className='extra right'>{removeLeadingZero(millisToString(auxTimer.aux3))}</div>
        </div>
      </div>
    </div>
  );
}
