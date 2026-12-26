import { ComponentProps } from 'react';

import { useExpectedStartData } from '../../../common/hooks/useSocket';
import { getEventStatus } from '../../../common/utils/eventStatus';
import { cx } from '../../../common/utils/styleUtils';
import { formatTimeUntil, getExpectedTimesFromExtendedEvent } from '../../../common/utils/time';
import { useTranslation } from '../../../translation/TranslationProvider';

type TimedEvent = NonNullable<Parameters<typeof getExpectedTimesFromExtendedEvent>[0]>;

interface TimeUntilProps extends Omit<ComponentProps<'span'>, 'children'> {
  event: Pick<TimedEvent, 'timeStart' | 'delay' | 'dayOffset' | 'totalGap' | 'overlapPush' | 'isLinkedToLoaded'>;
  dueClassName?: string;
}

/** The time until an upcoming event is expected to start, isolated from its view because it renders with the clock */
export default function TimeUntil({ event, className, dueClassName, ...elementProps }: TimeUntilProps) {
  const { getLocalizedString } = useTranslation();
  const state = useExpectedStartData();
  const { timeToStart } = getExpectedTimesFromExtendedEvent(
    { ...event, isLoaded: false, countToEnd: false, duration: 0 },
    state,
  );
  const isDue = getEventStatus({ isPast: false, isLoaded: false, isLive: false, timeToStart }) === 'due';

  return (
    <span {...elementProps} className={cx([className, isDue && dueClassName])}>
      {isDue ? getLocalizedString('timeline.due') : formatTimeUntil(timeToStart)}
    </span>
  );
}
