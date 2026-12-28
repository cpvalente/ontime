import { type OntimeEntry, isOntimeDelay, isOntimeEvent, isOntimeGroup, isOntimeMilestone } from 'ontime-types';
import { IoCopyOutline, IoReorderTwo } from 'react-icons/io5';

import { cx, getAccessibleColour } from '../../../common/utils/styleUtils';
import { formatDuration } from '../../../common/utils/time';
import { formatDelay } from '../rundown-delay/delay.utils';
import { formatRowTime } from '../rundown-event/rundownEvent.utils';

import style from './RundownDragPreview.module.scss';

interface RundownDragPreviewProps {
  entry: OntimeEntry;
  eventIndex?: number;
  /** why the entry cannot be dropped here */
  problem: string | null;
  isCloning: boolean;
}

export default function RundownDragPreview({ entry, eventIndex, problem, isCloning }: RundownDragPreviewProps) {
  const colour = isOntimeDelay(entry) ? '' : entry.colour;
  const isClone = isCloning && problem === null;
  const cueColours = colour ? getAccessibleColour(colour) : undefined;

  return (
    <div
      className={cx([
        style.preview,
        isOntimeGroup(entry) && style.group,
        isClone && style.cloning,
        problem && style.notAllowed,
      ])}
      style={{
        '--group-colour': colour || '#9d9d9d',
        ...(cueColours && { '--cue-bg': cueColours.backgroundColor, '--cue-text': cueColours.color }),
      }}
    >
      {isClone ? (
        <div className={style.clone}>
          <IoCopyOutline />
          Clone
        </div>
      ) : (
        <IoReorderTwo className={style.grip} />
      )}
      {(isOntimeEvent(entry) || isOntimeMilestone(entry)) && <div className={style.cue}>{entry.cue}</div>}
      <div className={style.text}>
        <div className={style.title}>
          {eventIndex !== undefined && <span className={style.index}>{eventIndex}</span>}
          {getTitle(entry)}
        </div>
        <div className={style.meta}>{problem ?? getMeta(entry)}</div>
      </div>
    </div>
  );
}

function getTitle(entry: OntimeEntry): string {
  if (isOntimeGroup(entry)) {
    return entry.title || 'Untitled group';
  }

  if (isOntimeEvent(entry) || isOntimeMilestone(entry)) {
    return entry.title || 'Untitled';
  }

  return 'Delay';
}

function getMeta(entry: OntimeEntry): string {
  if (isOntimeGroup(entry)) {
    const entryCount = `${entry.entries.length} ${entry.entries.length === 1 ? 'entry' : 'entries'}`;
    return `${entryCount} · ${formatDuration(entry.duration)}`;
  }

  if (isOntimeEvent(entry)) {
    return `${formatRowTime(entry.timeStart)} → ${formatRowTime(entry.timeEnd)}`;
  }

  if (isOntimeMilestone(entry)) {
    return 'Milestone';
  }

  return formatDelay(entry.duration);
}
