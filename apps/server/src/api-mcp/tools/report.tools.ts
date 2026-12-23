import { generateReport } from '../../api-data/report/report.service.js';
import { getReportSummary } from '../../api-data/report/report.utils.js';
import { getCurrentRundown } from '../../api-data/rundown/rundown.dao.js';
import { READ, defineTool } from '../mcp.toolkit.js';

export const reportTools = [
  defineTool({
    name: 'ontime_get_report',
    description:
      'Get the report of what actually ran, against the plan taken when the show started. Returns { show: { plannedStart, plannedEnd, plannedDuration, actualStart, actualEnd, actualDuration }, events } with the events which ran in order: { id, cue, title, flag, scheduledStart, startedAt, scheduledDuration, actualDuration, startedLate: negative when early, overran: negative when short }. The report adds up until the user clears it in the editor: if it holds a rehearsal or another rundown, whose events have no title, the show times cover all of it, so ask the user before summarising. startedLate also counts announced delays. All values are ms: starts and ends are a time of day, except that plannedEnd counts from the first day and passes 86400000 when the show ends on a later one; the rest are durations. null when unknown, eg: an event still running has no actualDuration, and the show has no actualEnd while one runs. Empty until an event is started.',
    annotations: READ,
    input: {},
    run: () => getReportSummary(generateReport(), getCurrentRundown().entries),
  }),
];
