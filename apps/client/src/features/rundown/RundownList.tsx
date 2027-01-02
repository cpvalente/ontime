import { Playback } from 'ontime-types';
import { memo } from 'react';

import EmptyFill from '../../common/components/state/EmptyFill';
import { ExpectedScheduleProvider } from '../../common/context/ExpectedScheduleContext';
import { useRundownScope } from '../../common/context/RundownScopeContext';
import { useRundownWithMetadata } from '../../common/hooks-query/useRundown';
import { useRundownEditor } from '../../common/hooks/useSocket';
import { useTranslation } from '../../translation/TranslationProvider';
import Rundown from './Rundown';

/** a rundown which is not loaded has no playback to follow */
const idleFeatureData = { playback: Playback.Stop, selectedEventId: null };

interface RundownListProps {
  showSummary?: boolean;
}

export default memo(RundownList);
function RundownList({ showSummary }: RundownListProps) {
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
    <ExpectedScheduleProvider>
      <Rundown
        order={data.order}
        flatOrder={data.flatOrder}
        entries={data.entries}
        id={data.id}
        rundownMetadata={rundownMetadata}
        featureData={featureData}
        showSummary={showSummary}
      />
    </ExpectedScheduleProvider>
  );
}
