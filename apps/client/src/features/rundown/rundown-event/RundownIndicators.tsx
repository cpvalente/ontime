import { useQueryClient } from '@tanstack/react-query';
import { Day, EntryId, Rundown } from 'ontime-types';
import { useState } from 'react';
import { IoChevronBack, IoChevronDown, IoChevronForward } from 'react-icons/io5';

import { getRundownCacheKey } from '../../../common/api/constants';
import { DropdownMenu, type DropdownMenuOption } from '../../../common/components/dropdown-menu/DropdownMenu';
import { useEntryActionsContext } from '../../../common/context/EntryActionsContext';
import { useRundownScope } from '../../../common/context/RundownScopeContext';
import { useScopedSelectedEventId } from '../../../common/hooks-query/useRundown';
import { cx } from '../../../common/utils/styleUtils';
import { formatDuration } from '../../../common/utils/time';
import { getAdjacentDayStarts } from '../rundown.utils';
import { useEventSelection } from '../useEventSelection';
import { formatGap, formatRowTime } from './rundownEvent.utils';
import { getTimingFixes, noFixes } from './timingFix.utils';

import style from './RundownIndicators.module.scss';

interface RundownIndicatorProps {
  eventId: EntryId;
  isNextDay: boolean;
  dayOffset: Day;
  gap: number;
  isPast: boolean;
  canFixTiming: boolean;
}

/** What is between an event and the one before it */
export default function RundownIndicators({
  eventId,
  gap,
  isNextDay,
  dayOffset,
  isPast,
  canFixTiming,
}: RundownIndicatorProps) {
  const gapLabel = formatGap(gap);

  return (
    <>
      {gapLabel && !isNextDay && (
        <div className={cx([gap < 0 ? style.overlap : style.gap, isPast && style.past])}>
          {canFixTiming ? <TimingMenu eventId={eventId} gap={gap} /> : gapLabel}
        </div>
      )}
      {isNextDay && (
        <div className={style.day}>
          <DayMenu dayOffset={dayOffset} />
          {gapLabel && <span className={style.break}>{gapLabel}</span>}
        </div>
      )}
    </>
  );
}

/**
 * Names the gap or overlap and offers the ways to remove it
 * The rundown is only read from the cache when the menu is used, so rows do not subscribe to it
 */
function TimingMenu({ eventId, gap }: { eventId: EntryId; gap: number }) {
  const queryClient = useQueryClient();
  const { rundownId } = useRundownScope();
  const selectedEventId = useScopedSelectedEventId();
  const { updateEntry } = useEntryActionsContext();
  const [{ resizePrevious, start, link, previousName }, setFixes] = useState(noFixes);

  const handleOpenChange = (open: boolean) => {
    const rundown = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId));
    if (open && rundown) setFixes(getTimingFixes(eventId, rundown.entries, rundown.flatOrder, selectedEventId));
  };

  const items: DropdownMenuOption[] = [];
  if (resizePrevious || link) {
    items.push({ type: 'header', label: `Previous: ${previousName}` });
  }
  if (resizePrevious) {
    items.push({
      type: 'item',
      label: `${gap < 0 ? 'Shorten' : 'Extend'} previous to ${formatDuration(resizePrevious.duration ?? 0, false)}`,
      // it may have been loaded since the menu opened
      disabled: resizePrevious.id === selectedEventId,
      onClick: () => updateEntry(resizePrevious),
    });
  }
  if (start) {
    items.push({
      type: 'item',
      label: `Start at ${formatRowTime(start.timeStart ?? 0)}`,
      onClick: () => updateEntry(start),
    });
  }
  if (link) {
    items.push({ type: 'item', label: 'Link to previous', onClick: () => updateEntry(link) });
  }
  if (items.length === 0) {
    items.push({ type: 'item', label: 'No quick fix, edit the times', disabled: true, onClick: () => undefined });
  }

  return (
    <DropdownMenu className={style.menuTrigger} onOpenChange={handleOpenChange} items={items}>
      {formatGap(gap)}
      <IoChevronDown className={style.caret} />
    </DropdownMenu>
  );
}

/**
 * Names the day and navigates to the neighbouring days
 * The rundown is only read from the cache when the menu is used, so rows do not subscribe to it
 */
function DayMenu({ dayOffset }: { dayOffset: Day }) {
  const queryClient = useQueryClient();
  const { rundownId } = useRundownScope();
  const selectAndReveal = useEventSelection((state) => state.selectAndReveal);
  const [days, setDays] = useState<ReturnType<typeof getAdjacentDayStarts>>({ previous: null, next: null });

  const handleOpenChange = (open: boolean) => {
    const rundown = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId));
    if (open && rundown) setDays(getAdjacentDayStarts(rundown, dayOffset));
  };

  return (
    <DropdownMenu
      className={style.menuTrigger}
      onOpenChange={handleOpenChange}
      items={[
        {
          type: 'item',
          label: 'Previous day',
          icon: IoChevronBack,
          disabled: !days.previous,
          onClick: () => days.previous && selectAndReveal(days.previous),
        },
        {
          type: 'item',
          label: 'Next day',
          icon: IoChevronForward,
          disabled: !days.next,
          onClick: () => days.next && selectAndReveal(days.next),
        },
      ]}
    >
      Day {dayOffset + 1}
      <IoChevronDown className={style.caret} />
    </DropdownMenu>
  );
}
