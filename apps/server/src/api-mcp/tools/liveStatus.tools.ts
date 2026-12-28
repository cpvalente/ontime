import { toAutomationState } from '../../api-data/automation/utils/automation.utils.js';
import { eventStore } from '../../stores/EventStore.js';
import { READ, defineTool } from '../mcp.toolkit.js';
import { getLiveSummary } from './liveStatus.summary.js';

export const liveStatusTools = [
  defineTool({
    name: 'ontime_get_timer_state',
    description:
      'Get the live show status. Returns: summary (a plain sentence you can repeat to the user), clock (time of day), timer ({ playback, current: time left, negative when over, elapsed, duration, phase, secondaryTimer: wait before a roll start, expectedFinish, addedTime, startedAt, timeWarning, timeDanger }), rundown (plannedStart, plannedEnd, actualStart, actualGroupStart, currentDay, numEvents, selectedEventIndex), offset ({ current: positive is behind schedule, negative ahead, 0 until an event starts, expectedGroupEnd, expectedFlagStart: next flagged event, expectedRundownEnd }), eventNow, eventNext, eventFlag, groupNow (entry objects or null), message, auxtimer1 to auxtimer3. Values are ms. Times are ms from midnight; the expected* times count from midnight of the current day and pass 86400000 when they fall on a later day. plannedEnd does the same from the first day of the rundown.',
    annotations: READ,
    input: {},
    run: () => {
      // with the one offset users see, as automations read it
      const store = toAutomationState(eventStore.poll());
      const { clock, timer, rundown, offset, eventNow, eventNext, eventFlag, groupNow, message } = store;
      const { auxtimer1, auxtimer2, auxtimer3 } = store;
      return {
        summary: getLiveSummary(store),
        clock,
        timer,
        rundown,
        offset,
        eventNow,
        eventNext,
        eventFlag,
        groupNow,
        message,
        auxtimer1,
        auxtimer2,
        auxtimer3,
      };
    },
  }),
];
