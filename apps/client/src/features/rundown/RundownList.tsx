import { Playback } from 'ontime-types';
import { memo } from 'react';

import EmptyFill from '../../common/components/state/EmptyFill';
import { useRundownScope } from '../../common/context/RundownScopeContext';
import { useRundownWithMetadata } from '../../common/hooks-query/useRundown';
import { useRundownEditor } from '../../common/hooks/useSocket';
import { useTranslation } from '../../translation/TranslationProvider';
import Rundown from './Rundown';
import RundownSummary from './rundown-header/RundownSummary';

/** a rundown which is not loaded has no playback to follow */
const idleFeatureData = { playback: Playback.Stop, selectedEventId: null, nextEventId: null };

interface RundownListProps {
  showSummary?: boolean;
  /** a rundown in its own window also shows over and under */
  showOffset?: boolean;
}

export default memo(RundownList);
function RundownList({ showSummary, showOffset }: RundownListProps) {
  const { isLoaded } = useRundownScope();
  const { data, status, rundownMetadata } = useRundownWithMetadata();
  const runtimeFeatureData = useRundownEditor();
  const featureData = isLoaded ? runtimeFeatureData : idleFeatureData;
  const { getLocalizedString } = useTranslation();

  // avoid showing the editable empty state before we know whether the rundown is actually empty
  if (status === 'pending') {
    return <EmptyFill text='Loading…' />;
  }

  if (status === 'error') {
    return <EmptyFill text={getLocalizedString('common.no_data')} />;
  }

  return (
    <Rundown
      order={data.order}
      flatOrder={data.flatOrder}
      entries={data.entries}
      id={data.id}
      rundownMetadata={rundownMetadata}
      featureData={featureData}
      summary={showSummary && <RundownSummary inColumns showOffset={showOffset} />}
    />
  );
}
