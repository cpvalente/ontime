import type { AutomationUsage } from 'ontime-types';

/** The rundowns with events that use an automation, and how many */
export default function AutomationUsageList({ usage }: { usage: AutomationUsage }) {
  return (
    <>
      <p>This automation is used by events in:</p>
      <ul>
        {usage.map(({ rundownId, title, eventCount }) => (
          <li key={rundownId}>
            {title}: {eventCount === 1 ? '1 event' : `${eventCount} events`}
          </li>
        ))}
      </ul>
    </>
  );
}
