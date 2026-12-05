import { TimerType } from 'ontime-types';
import { ComponentProps } from 'react';
import { IoArrowDown, IoArrowUp, IoBan, IoTime } from 'react-icons/io5';
import { LuArrowDownToLine } from 'react-icons/lu';

import { CornerWithPip } from '../../../common/components/editor-utils/EditorUtils';
import Tag from '../../../common/components/tag/Tag';
import { useMessagePreview } from '../../../common/hooks/useSocket';
import { handleLinks } from '../../../common/utils/linkUtils';
import { cx } from '../../../common/utils/styleUtils';
import PipRoot from '../../../views/editor/pip-timer/PipRoot';
import { PipTimer } from '../../../views/editor/pip-timer/PipTimer';
import { useViewTimers } from '../../../views/timer/useViewTimers';
import { getPreviewState, getShowsGroup, PreviewState } from './timerPreview.utils';

import style from './TimerPreview.module.scss';

const previewStateTag: Record<PreviewState, { label: string; variant: ComponentProps<typeof Tag>['variant'] }> = {
  onAir: { label: 'On air', variant: 'active' },
  paused: { label: 'Paused', variant: 'warning' },
  overtime: { label: 'Overtime', variant: 'danger' },
  waiting: { label: 'Waiting', variant: 'default' },
  armed: { label: 'Armed', variant: 'default' },
  stopped: { label: 'Stopped', variant: 'default' },
  blackout: { label: 'Blackout', variant: 'default' },
};

const timerTypeIcon = {
  [TimerType.CountDown]: <IoArrowDown />,
  [TimerType.CountUp]: <IoArrowUp />,
  [TimerType.Clock]: <IoTime />,
  [TimerType.None]: <IoBan />,
};

const timerTypeLabel = {
  [TimerType.CountDown]: 'Count down',
  [TimerType.CountUp]: 'Count up',
  [TimerType.Clock]: 'Clock',
  [TimerType.None]: 'No timer',
};

export default function TimerPreview() {
  const { countToEnd, timerType, playback, phase, blackout, swap, secondarySource } = useMessagePreview();
  const { main, secondary, groupLeads } = useViewTimers();
  const showsGroup = getShowsGroup(groupLeads, swap, secondarySource, secondary !== null);
  // the tags describe the timer in the main spot, so they never disagree with the picture
  const state = showsGroup ? main.time : { playback, phase };
  const stateTag = previewStateTag[getPreviewState(state.playback, state.phase, blackout)];
  const typeTag = showsGroup
    ? { icon: timerTypeIcon[main.timerType], label: 'Group', countToEnd: false }
    : timerType && { icon: timerTypeIcon[timerType], label: timerTypeLabel[timerType], countToEnd };

  return (
    <div className={style.preview}>
      <div className={style.frame}>
        <PipTimer inline />
        <CornerWithPip onExtractClick={(event) => handleLinks('timer', event)} pipElement={<PipRoot />} />
        <div className={style.tags}>
          <Tag variant={stateTag.variant} className={cx([style.tag, style.state])}>
            {stateTag.label}
          </Tag>
          {typeTag && (
            // a written label rather than a tooltip, which touch screens cannot show
            <Tag className={cx([style.tag, style.timerType])}>
              {typeTag.icon}
              <span className={style.label}>{typeTag.label}</span>
              {typeTag.countToEnd && (
                <span className={style.countToEnd}>
                  <LuArrowDownToLine />
                  <span className={style.label}>to end</span>
                </span>
              )}
            </Tag>
          )}
        </div>
      </div>
    </div>
  );
}
