import { EntryId } from 'ontime-types';
import { ComponentProps } from 'react';

import { useTimeUntilExpectedStart } from '../../../common/hooks/useTimeUntilExpectedStart';
import { cx } from '../../../common/utils/styleUtils';
import { formatTimeUntil } from '../../../common/utils/time';
import { useTranslation } from '../../../translation/TranslationProvider';
import TranslatedTimeSpan from '../time-span/TranslatedTimeSpan';

interface TimeUntilProps extends Omit<ComponentProps<'span'>, 'children'> {
  id: EntryId;
  dueClassName?: string;
}

/** The time until an upcoming event is expected to start, isolated from its view because it renders with the clock */
export default function TimeUntil({ id, className, dueClassName, ...elementProps }: TimeUntilProps) {
  const { getLocalizedString } = useTranslation();
  const timeToStart = useTimeUntilExpectedStart(id);
  if (timeToStart === null) return null;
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
