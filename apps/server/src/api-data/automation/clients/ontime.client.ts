import { type EntryId, type Instant, LogOrigin, OntimeAction, Playback } from 'ontime-types';
import { parseUserTime } from 'ontime-utils';
import { DeepReadonly } from 'ts-essentials';

import * as timeCore from '../../../lib/time-core/timeCore.js';
import { auxTimerService } from '../../../services/aux-timer-service/auxTimer.service.js';
import * as messageService from '../../../services/message-service/message.service.js';
import { runtimeService } from '../../../services/runtime-service/runtime.service.js';
import { timerConfig } from '../../../setup/config.js';
import { eventStore } from '../../../stores/EventStore.js';
import * as logger from '../../logs/logs.service.js';
import { parseTemplateNested } from '../utils/automation.templates.js';
import type { AutomationState } from '../utils/automation.utils.js';

/**
 * @param finishedAt - when the event ended, if that is what triggered the action
 */
export function toOntimeAction(action: OntimeAction, store: DeepReadonly<AutomationState>, finishedAt?: Instant) {
  const actionType = action.action;
  switch (actionType) {
    // Aux timer actions
    case 'aux1-start':
      return auxTimerService.start(1);
    case 'aux1-stop':
      return auxTimerService.stop(1);
    case 'aux1-pause':
      return auxTimerService.pause(1);
    case 'aux1-set': {
      const time = parseUserTime(action.time);
      return auxTimerService.setTime(time, 1);
    }
    case 'aux2-start':
      return auxTimerService.start(2);
    case 'aux2-stop':
      return auxTimerService.stop(2);
    case 'aux2-pause':
      return auxTimerService.pause(2);
    case 'aux2-set': {
      const time = parseUserTime(action.time);
      return auxTimerService.setTime(time, 2);
    }
    case 'aux3-start':
      return auxTimerService.start(3);
    case 'aux3-stop':
      return auxTimerService.stop(3);
    case 'aux3-pause':
      return auxTimerService.pause(3);
    case 'aux3-set': {
      const time = parseUserTime(action.time);
      return auxTimerService.setTime(time, 3);
    }

    // Playback actions
    case 'playback-start':
      return runtimeService.start();
    case 'playback-next':
      return finishedAt === undefined ? runtimeService.startNext() : playNextOnEnd(store.eventNow?.id, finishedAt);
    case 'playback-load-next':
      return finishedAt === undefined ? runtimeService.loadNext() : loadNextOnEnd();
    case 'playback-stop':
      return runtimeService.stop();
    case 'playback-pause':
      return runtimeService.pause();
    case 'playback-roll':
      return runtimeService.roll();
    case 'offset-reset':
      return runtimeService.resetOffset();
    case 'offset-plan':
      return runtimeService.clearOffsetReset();

    // Message actions
    case 'message-set': {
      messageService.patch({
        timer: {
          text: action.text ? parseTemplateNested(action.text, store) : action.text,
          visible: action.visible,
        },
      });
      break;
    }
    case 'message-secondary': {
      const secondary = action.text ? parseTemplateNested(action.text, store) : action.text;
      const patch =
        action.secondarySource === undefined
          ? { secondary }
          : {
              timer: {
                secondarySource: action.secondarySource,
              },
              secondary,
            };

      messageService.patch(patch);
      break;
    }

    default: {
      actionType satisfies never;
      logger.warning(LogOrigin.Automation, 'Ontime action skipped', {
        reason: 'unknown-action',
        action: String(actionType),
      });
      break;
    }
  }
}

/** Loads the next event once the call which finished this one is done */
function loadNextOnEnd() {
  setTimeout(() => runtimeService.loadNext(), 0);
}

/** Starts the next event when this one ends, which may be a moment after it was detected */
function playNextOnEnd(finishedId: EntryId | undefined, end: Instant) {
  setTimeout(
    () => {
      // playback may have changed while waiting
      const { eventNow, timer } = eventStore.poll();
      if (eventNow?.id !== finishedId || timer.playback !== Playback.Play) return;

      // after a time skip (eg: the system slept) the end is long past, so the next event starts now
      const firedAt = timeCore.now();
      const isOnTime = timeCore.timeSince(firedAt, end) <= timerConfig.skipLimit;
      if (!isOnTime) logger.info(LogOrigin.Automation, 'Next event started late', { reason: 'time-skip' });
      runtimeService.startNext(isOnTime ? end : firedAt);
    },
    Math.max(0, timeCore.timeUntil(timeCore.now(), end)),
  );
}
