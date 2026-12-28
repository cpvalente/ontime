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
  isValidDrop: boolean;
  /** whether the drop leaves the entry in place and adds a copy */
  isCloning: boolean;
}

export default function RundownDragPreview({ entry, eventIndex, isValidDrop, isCloning }: RundownDragPreviewProps) {
  const colour = isOntimeDelay(entry) ? '' : entry.colour;
  const cueColours = colour ? getAccessibleColour(colour) : undefined;

  return (
    <div
      className={cx([
        style.preview,
        isOntimeGroup(entry) && style.group,
        isCloning && style.cloning,
        !isValidDrop && style.notAllowed,
      ])}
      style={{
        '--group-colour': colour || '#9d9d9d',
        ...(cueColours && { '--cue-bg': cueColours.backgroundColor, '--cue-text': cueColours.color }),
      }}
    >
      {isCloning ? <IoCopyOutline className={style.grip} /> : <IoReorderTwo className={style.grip} />}
      {(isOntimeEvent(entry) || isOntimeMilestone(entry)) && <div className={style.cue}>{entry.cue}</div>}
      <div>
        <div className={style.title}>
          {eventIndex !== undefined && <span className={style.index}>{eventIndex}</span>}
          {getTitle(entry)}
        </div>
        <div className={style.meta}>{getMessage(entry, isValidDrop, isCloning)}</div>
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

function getMessage(entry: OntimeEntry, isValidDrop: boolean, isCloning: boolean): string {
  if (!isValidDrop) return 'Groups cannot be nested';
  return isCloning ? 'Clone' : getMeta(entry);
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
