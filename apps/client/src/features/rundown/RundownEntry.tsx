import {
  EntryId,
  OntimeEntry,
  Playback,
  SupportedEntry,
  isOntimeDelay,
  isOntimeEvent,
  isOntimeMilestone,
} from 'ontime-types';
import { MouseEvent, ReactNode } from 'react';

import type { DelayTarget } from './rundown-delay/delay.utils';
import RundownDelay from './rundown-delay/RundownDelay';
import RundownEvent from './rundown-event/RundownEvent';
import RundownMilestone from './rundown-milestone/RundownMilestone';

interface RundownEntryProps {
  type: SupportedEntry;
  isPast: boolean;
  data: OntimeEntry;
  automationsEnabled?: boolean;
  loaded: boolean;
  eventIndex: number;
  hasCursor: boolean;
  isEditMode: boolean;
  showTimeUntil: boolean;
  isNextDay: boolean;
  playback?: Playback; // we only care about this if this event is playing
  isRolling: boolean; // we need to know even if not related to this event
  totalGap: number;
  overlapPush: number;
  isLinkedToLoaded: boolean;
  /** the first event a delay moves */
  delayTarget?: DelayTarget | null;
  /** adds entries above and below, on the row with the cursor */
  quickAdd?: ReactNode;
  onEdit: (id: EntryId) => void;
  onMenu: (event: MouseEvent<HTMLElement>, id: EntryId) => void;
}

export default function RundownEntry({
  isPast,
  data,
  automationsEnabled,
  loaded,
  hasCursor,
  isEditMode,
  showTimeUntil,
  playback,
  isRolling,
  eventIndex,
  isNextDay,
  totalGap,
  overlapPush,
  isLinkedToLoaded,
  delayTarget = null,
  quickAdd,
  onEdit,
  onMenu,
}: RundownEntryProps) {
  'use memo';

  if (isOntimeEvent(data)) {
    return (
      <RundownEvent
        eventId={data.id}
        eventIndex={eventIndex}
        cue={data.cue}
        timeStart={data.timeStart}
        timeEnd={data.timeEnd}
        duration={data.duration}
        timeStrategy={data.timeStrategy}
        linkStart={data.linkStart}
        flag={data.flag}
        countToEnd={data.countToEnd}
        timerType={data.timerType}
        title={data.title}
        note={data.note}
        delay={data.delay}
        automationsEnabled={automationsEnabled}
        colour={data.colour}
        isPast={isPast}
        skip={data.skip}
        parent={data.parent}
        loaded={loaded}
        isEditMode={isEditMode}
        showTimeUntil={showTimeUntil}
        playback={playback}
        isRolling={isRolling}
        gap={data.gap}
        isNextDay={isNextDay}
        dayOffset={data.dayOffset}
        totalGap={totalGap}
        overlapPush={overlapPush}
        isLinkedToLoaded={isLinkedToLoaded}
        triggers={data.triggers.length}
        quickAdd={quickAdd}
        onEdit={onEdit}
        onMenu={onMenu}
      />
    );
  } else if (isOntimeDelay(data)) {
    return (
      <RundownDelay
        data={data}
        target={delayTarget}
        hasCursor={hasCursor}
        isEditMode={isEditMode}
        quickAdd={quickAdd}
        onMenu={onMenu}
      />
    );
  } else if (isOntimeMilestone(data)) {
    return (
      <RundownMilestone
        colour={data.colour}
        cue={data.cue}
        entryId={data.id}
        hasCursor={hasCursor}
        isEditMode={isEditMode}
        title={data.title}
        quickAdd={quickAdd}
        onEdit={onEdit}
        onMenu={onMenu}
      />
    );
  }
  return null;
}
