import { OntimeView } from 'ontime-types';
import { useMemo } from 'react';

import EmptyFill from '../../common/components/state/EmptyFill';
import ViewParamsEditor from '../../common/components/view-params-editor/ViewParamsEditor';
import { ExpectedScheduleProvider } from '../../common/context/ExpectedScheduleContext';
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
import { getScopedRundown, getTimelineEvents, getUpcomingEvents } from './timeline.utils';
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

  return (
    <ExpectedScheduleProvider>
      <TimelinePage {...data} />
    </ExpectedScheduleProvider>
  );
}

function TimelinePage({ events, customFields, projectData, settings, isMirrored }: TimelineData) {
  const selectedEventId = useSelectedEventId();
  const { mainSource, secondarySource, hidePast } = useTimelineOptions();
  const { getLocalizedString } = useTranslation();

  // holds copy of the rundown with only relevant events
  const scopedRundown = useMemo(
    () => getScopedRundown(events, selectedEventId, hidePast),
    [events, selectedEventId, hidePast],
  );

  // gather card options
  const { now, next, followedBy } = useMemo(() => {
    return getUpcomingEvents(scopedRundown, selectedEventId);
  }, [scopedRundown, selectedEventId]);

  // populate options
  const defaultFormat = getDefaultFormat(settings?.timeFormat);
  const progressOptions = useMemo(() => getTimelineOptions(defaultFormat, customFields), [defaultFormat, customFields]);

  const hasContent = getTimelineEvents(scopedRundown).length > 0;

  return (
    <div className={cx(['timeline', isMirrored && 'mirror'])} data-testid='timeline-view'>
      <ViewParamsEditor target={OntimeView.Timeline} viewOptions={progressOptions} />
      <ViewHeader projectData={projectData}>
        <ViewClock />
      </ViewHeader>

      <TimelineSections
        now={now}
        next={next}
        followedBy={followedBy}
        mainSource={mainSource}
        secondarySource={secondarySource}
      />

      {hasContent ? <Timeline rundown={scopedRundown} /> : <EmptyFill text={getLocalizedString('common.no_data')} />}
    </div>
  );
}
