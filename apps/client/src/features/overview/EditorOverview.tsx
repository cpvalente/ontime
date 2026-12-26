import { PropsWithChildren, memo } from 'react';

import {
  ClockOverview,
  MetadataTimes,
  OffsetOverview,
  ProgressOverview,
  StartTimesRuntime,
} from './composite/TimeElements';
import TitleOverview from './composite/TitleOverview';
import { OverviewWrapper } from './OverviewWrapper';

import style from './Overview.module.scss';

export default memo(EditorOverview);

function EditorOverview({ children }: PropsWithChildren) {
  return (
    <OverviewWrapper navElements={children}>
      <OverviewControl />
    </OverviewWrapper>
  );
}

function OverviewControl() {
  return (
    <>
      <TitleOverview />
      <div className={style.inline}>
        <StartTimesRuntime shouldFormat />
        <ProgressOverview />
        <OffsetOverview />
      </div>
      <MetadataTimes />
      <ClockOverview shouldFormat />
    </>
  );
}
