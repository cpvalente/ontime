import { OntimeEvent } from 'ontime-types';
import { ComponentProps } from 'react';

import { ExtendedEntry } from '../../../common/utils/rundownMetadata';
import { cx } from '../../../common/utils/styleUtils';
import { formatTimeUntil, useTimeUntilExpectedStart } from '../../../common/utils/time';
import { useTranslation } from '../../../translation/TranslationProvider';
import TranslatedTimeSpan from '../time-span/TranslatedTimeSpan';

interface TimeUntilProps extends Omit<ComponentProps<'span'>, 'children'> {
  event: Pick<
    ExtendedEntry<OntimeEvent>,
    'timeStart' | 'delay' | 'dayOffset' | 'totalGap' | 'overlapPush' | 'isLinkedToLoaded'
  >;
  dueClassName?: string;
}

/** The time until an upcoming event is expected to start, isolated from its view because it renders with the clock */
export default function TimeUntil({ event, className, dueClassName, ...elementProps }: TimeUntilProps) {
  const { getLocalizedString } = useTranslation();
  const timeToStart = useTimeUntilExpectedStart(event, event);
  const isDue = timeToStart <= 0;

  return (
    <span {...elementProps} className={cx([className, isDue && dueClassName])}>
      {isDue ? (
        getLocalizedString('timeline.due')
      ) : (
        <TranslatedTimeSpan text={formatTimeUntil(timeToStart)} label='timeline.until' />
      )}
    </span>
  );
}
