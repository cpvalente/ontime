import { isOntimeGroup } from 'ontime-types';

import { useLoadedRundown } from '../../common/hooks-query/useLoadedRundown';
import { getAccessibleColour } from '../../common/utils/styleUtils';
import { defaultGroupColour } from '../common/group-colours/groupColours';
import type { GroupBand } from './timeline.utils';

import style from './Timeline.module.scss';

/** Names a group above its events */
export default function TimelineGroup({ id, colour, left, width }: GroupBand) {
  const { data: rundown } = useLoadedRundown();
  const group = rundown.entries[id];

  return (
    <div
      className={style.group}
      style={{ ...getAccessibleColour(colour || defaultGroupColour), left, width: `calc(${width}px - 2px)` }}
    >
      <span className={style.groupTitle}>{isOntimeGroup(group) && group.title}</span>
    </div>
  );
}
