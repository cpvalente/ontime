import { useQuery } from '@tanstack/react-query';
import { OntimeDelay } from 'ontime-types';

import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { rundownQuery } from '../../../common/hooks-query/useRundownById';
import { formatDelayedStart } from '../rundown-event/rundownEvent.utils';
import { formatDelay, getDelayPreview, parseDelay } from './delay.utils';

import style from './RundownDelay.module.scss';

interface DelayPreviewProps {
  delay: OntimeDelay;
  typed: string;
}

/** What the typed value does to the next event, which nobody else sees yet */
export default function DelayPreview({ delay, typed }: DelayPreviewProps) {
  const { rundownId } = useRundownScope();
  // follows what the list has fetched, a row does not fetch the rundown itself
  const { data } = useQuery({ ...rundownQuery(rundownId ?? ''), enabled: false });
  const duration = parseDelay(typed);
  if (duration === null) {
    // not yet a time, eg: a minus sign
    if (/^\s*[+-]?\s*$/.test(typed)) return null;
    return `Not a time. Stays at ${formatDelay(delay.duration)}`;
  }
  if (!data) return null;

  const preview = getDelayPreview(delay, duration, data.entries, data.flatOrder);
  if (!preview) return 'No event after it';

  const { event, eventDelay } = preview;
  return (
    <>
      {eventDelay === 0 ? 'On plan at ' : 'New start '}
      <span className={eventDelay === 0 ? undefined : style.delayed}>
        {formatDelayedStart(event.timeStart, eventDelay)}
      </span>
      {`, ${event.title || event.cue || 'Untitled'}`}
    </>
  );
}
