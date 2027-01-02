import { MaybeString } from 'ontime-types';
import { memo } from 'react';

import { ExpectedScheduleProvider } from '../../../common/context/ExpectedScheduleContext';
import Schedule from './Schedule';
import { ScheduleProvider } from './ScheduleContext';
import ScheduleNav from './ScheduleNav';

interface ScheduleExportProps {
  selectedId: MaybeString;
}

export default memo(ScheduleExport);
function ScheduleExport(props: ScheduleExportProps) {
  const { selectedId } = props;
  return (
    <ScheduleProvider selectedEventId={selectedId}>
      <ScheduleNav className='schedule-nav-container' />
      <ExpectedScheduleProvider>
        <Schedule className='schedule-container' />
      </ExpectedScheduleProvider>
    </ScheduleProvider>
  );
}
