import type { MaybeNumber, OntimeReport, ReportData, Rundown, RundownEntries, ShowReport } from 'ontime-types';
import { isOntimeEvent } from 'ontime-types';
import { dayInMs, getEventVariance, getReportTimePosition } from 'ontime-utils';

export function getActualShowTimes(
  report: OntimeReport,
): Pick<ShowReport, 'actualStart' | 'actualEnd' | 'actualDuration'> {
  let firstStart = Number.POSITIVE_INFINITY;
  let lastEnd = Number.NEGATIVE_INFINITY;
  let actualStart: number | null = null;
  let actualEnd: number | null = null;

  for (const entry of Object.values(report)) {
    if (entry.startedAt !== null && entry.startedAtDay !== null) {
      const start = entry.startedAtDay * dayInMs + entry.startedAt;
      if (start < firstStart) {
        firstStart = start;
        actualStart = entry.startedAt;
      }
    }

    if (entry.endedAt !== null && entry.endedAtDay !== null) {
      const end = entry.endedAtDay * dayInMs + entry.endedAt;
      if (end > lastEnd) {
        lastEnd = end;
        actualEnd = entry.endedAt;
      }
    }
  }

  return {
    actualStart,
    actualEnd,
    actualDuration: actualStart === null || actualEnd === null ? null : lastEnd - firstStart,
  };
}

export function getPlannedShowDuration(rundown: Rundown): number | null {
  let firstStart = Number.POSITIVE_INFINITY;
  let lastEnd = Number.NEGATIVE_INFINITY;

  for (const id of rundown.flatOrder) {
    const entry = rundown.entries[id];
    if (!entry || !isOntimeEvent(entry) || entry.skip) continue;

    const start = entry.dayOffset * dayInMs + entry.timeStart;
    firstStart = Math.min(firstStart, start);
    lastEnd = Math.max(lastEnd, start + entry.duration);
  }

  return Number.isFinite(firstStart) ? lastEnd - firstStart : null;
}

type ReportedEvent = {
  id: string;
  cue: string;
  title: string;
  flag: boolean;
  scheduledStart: number;
  startedAt: MaybeNumber;
  scheduledDuration: number;
  actualDuration: MaybeNumber;
  /** negative when the event started early */
  startedLate: MaybeNumber;
  /** negative when the event ran short */
  overran: MaybeNumber;
};

/**
 * The report without the rundown it was measured against: the events which ran, in the order they ran.
 * @param currentEntries names events added to the rundown after the report took its snapshot
 */
export function getReportSummary(
  { eventReports, rundown, show }: ReportData,
  currentEntries: RundownEntries,
): { show: ShowReport; events: ReportedEvent[] } {
  const events = Object.entries(eventReports)
    // stopping an event which was only loaded also leaves an entry
    .filter(([, { startedAt }]) => startedAt !== null)
    .map(([id, report]) => {
      const entry = rundown?.entries[id] ?? currentEntries[id];
      const event = entry && isOntimeEvent(entry) ? entry : null;
      const scheduled = getReportTimePosition(report.scheduledStart, report.scheduledDay);
      const started = getReportTimePosition(report.startedAt, report.startedAtDay);
      const { actualDuration, delta } = getEventVariance(report);

      return {
        position: started ?? scheduled,
        id,
        cue: event?.cue ?? '',
        title: event?.title ?? '',
        flag: event?.flag ?? false,
        scheduledStart: report.scheduledStart,
        startedAt: report.startedAt,
        scheduledDuration: report.scheduledDuration,
        actualDuration,
        startedLate: started === null ? null : started - scheduled,
        overran: actualDuration === null ? null : delta,
      };
    })
    .sort((a, b) => a.position - b.position)
    .map(({ position: _position, ...event }) => event);

  const hasEnded = events.length > 0 && Object.values(eventReports).every(({ endedAt }) => endedAt !== null);
  return { show: hasEnded ? show : { ...show, actualEnd: null, actualDuration: null }, events };
}
