import { OntimeEvent } from 'ontime-types';
import { millisToString, removeLeadingZero } from 'ontime-utils';

import { useLoadedRundown } from '../../common/hooks-query/useLoadedRundown';
import { useIsLive, useTimer } from '../../common/hooks/useSocket';
import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import { formatTimeUntil } from '../../common/utils/time';
import { useTranslation } from '../../translation/TranslationProvider';
import TranslatedTimeSpan from '../common/time-span/TranslatedTimeSpan';
import TimeUntil from '../common/time-until/TimeUntil';
import { getMainText, getPropertyValue, isOvertime } from '../common/viewUtils';
import TimelineSection from './timeline-section/TimelineSection';

interface TimelineSectionsProps {
  now: ExtendedEntry<OntimeEvent> | null;
  next: ExtendedEntry<OntimeEvent> | null;
  followedBy: ExtendedEntry<OntimeEvent> | null;
  mainSource: keyof OntimeEvent | null;
  secondarySource: keyof OntimeEvent | null | 'none';
}

export default function TimelineSections({
  now,
  next,
  followedBy,
  mainSource,
  secondarySource,
}: TimelineSectionsProps) {
  const { getLocalizedString } = useTranslation();
  const { data: rundown } = useLoadedRundown();
  const isLive = useIsLive();

  return (
    <div className='title-grid'>
      <TimelineSection
        category='now'
        event={now}
        isLive={now !== null && isLive}
        label={getLocalizedString('common.now')}
        title={now ? getMainText(now, mainSource) || '-' : getLocalizedString('countdown.waiting')}
        secondary={getPropertyValue(now, secondarySource, rundown.entries)}
      >
        {now && (isLive ? <RemainingTime /> : getLocalizedString('countdown.loaded'))}
      </TimelineSection>
      <TimelineSection
        category='next'
        event={next}
        label={getLocalizedString('common.next')}
        title={getMainText(next, mainSource) || '-'}
        secondary={getPropertyValue(next, secondarySource, rundown.entries)}
      >
        {next && <TimeUntil event={next} dueClassName='section__until--due' />}
      </TimelineSection>
      <TimelineSection
        category='followedBy'
        event={followedBy}
        label={getLocalizedString('timeline.followedby')}
        title={getMainText(followedBy, mainSource) || '-'}
        secondary={getPropertyValue(followedBy, secondarySource, rundown.entries)}
      >
        {followedBy && <TimeUntil event={followedBy} dueClassName='section__until--due' />}
      </TimelineSection>
    </div>
  );
}

/** Time left in the running event, isolated because it renders with the timer */
function RemainingTime() {
  const { current } = useTimer();
  if (current === null) return null;
  if (isOvertime(current)) {
    return <span className='section__until--over'>{removeLeadingZero(millisToString(current))}</span>;
  }
  return <TranslatedTimeSpan text={formatTimeUntil(current)} label='timeline.left' />;
}
