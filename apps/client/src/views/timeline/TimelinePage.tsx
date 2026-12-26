import { OntimeView } from 'ontime-types';
import { useMemo } from 'react';

import EmptyFill from '../../common/components/state/EmptyFill';
import ViewParamsEditor from '../../common/components/view-params-editor/ViewParamsEditor';
import { useSelectedEventId } from '../../common/hooks/useSocket';
import { useWindowTitle } from '../../common/hooks/useWindowTitle';
import { cx } from '../../common/utils/styleUtils';
import { getDefaultFormat } from '../../common/utils/time';
import { useTranslation } from '../../translation/TranslationProvider';
import ViewLoadError from '../common/load-error/ViewLoadError';
import Loader from '../common/loader/Loader';
import ViewClock from '../common/view-header/ViewClock';
import ViewHeader from '../common/view-header/ViewHeader';
import Timeline from './Timeline';
import { getTimelineOptions, useTimelineOptions } from './timeline.options';
import { getUpcomingEvents, useScopedRundown } from './timeline.utils';
import TimelineSections from './TimelineSections';

import './TimelinePage.scss';
import { TimelineData, useTimelineData } from './useTimelineData';

export default function TimelinePageLoader() {
  const { data, status } = useTimelineData();

  useWindowTitle('Timeline');

  if (status === 'pending') {
    return <Loader />;
  }

  if (status === 'error') {
    return <ViewLoadError />;
  }

  return <TimelinePage {...data} />;
}

function TimelinePage({ events, customFields, projectData, settings, isMirrored }: TimelineData) {
  const selectedEventId = useSelectedEventId();
  const { mainSource, secondarySource, timeformat } = useTimelineOptions();
  const { getLocalizedString } = useTranslation();

  // holds copy of the rundown with only relevant events
  const { scopedRundown, firstStart, totalDuration } = useScopedRundown(events, selectedEventId);

  // gather card options
  const { now, next, followedBy } = useMemo(() => {
    return getUpcomingEvents(scopedRundown, selectedEventId);
  }, [scopedRundown, selectedEventId]);

  // populate options
  const defaultFormat = getDefaultFormat(settings?.timeFormat);
  const progressOptions = useMemo(() => getTimelineOptions(defaultFormat, customFields), [defaultFormat, customFields]);

  const hasContent = totalDuration > 0;

  return (
    <div className={cx(['timeline', isMirrored && 'mirror'])} data-testid='timeline-view'>
      <ViewParamsEditor target={OntimeView.Timeline} viewOptions={progressOptions} />
      <ViewHeader projectData={projectData}>
        <ViewClock timeformat={timeformat} />
      </ViewHeader>

      <TimelineSections
        now={now}
        next={next}
        followedBy={followedBy}
        mainSource={mainSource}
        secondarySource={secondarySource}
      />

      {hasContent ? (
        <Timeline
          firstStart={firstStart}
          rundown={scopedRundown}
          selectedEventId={selectedEventId}
          totalDuration={totalDuration}
        />
      ) : (
        <EmptyFill text={getLocalizedString('common.no_data')} />
      )}
    </div>
  );
}
