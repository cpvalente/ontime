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
import { formatGap, formatShortTime } from './rundownEvent.utils';
import { getNewDayReason, getTimingFixes, noFixes } from './timingFix.utils';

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
  const label = isNextDay ? [`Day ${dayOffset + 1}`, gapLabel].filter(Boolean).join(' · ') : gapLabel;
  if (!label) return null;

  const type = isNextDay ? style.day : gap < 0 ? style.overlap : style.gap;
  return (
    <div className={cx([type, isPast && style.past])}>
      {isNextDay || canFixTiming ? (
        <IndicatorMenu
          eventId={eventId}
          gap={gap}
          newDay={isNextDay ? dayOffset : null}
          canFixTiming={canFixTiming}
          label={label}
        />
      ) : (
        label
      )}
    </div>
  );
}

interface IndicatorMenuProps {
  eventId: EntryId;
  gap: number;
  newDay: Day | null;
  canFixTiming: boolean;
  label: string;
}

/**
 * Names a gap, overlap or new day, and offers the ways to remove it and to go to the neighbouring days
 * The rundown is only read from the cache when the menu is used, so rows do not subscribe to it
 */
function IndicatorMenu({ eventId, gap, newDay, canFixTiming, label }: IndicatorMenuProps) {
  const queryClient = useQueryClient();
  const { rundownId } = useRundownScope();
  const selectedEventId = useScopedSelectedEventId();
  const { updateEntry } = useEntryActionsContext();
  const selectAndReveal = useEventSelection((state) => state.selectAndReveal);
  const [{ resizePrevious, start, link, previousName }, setFixes] = useState(noFixes);
  const [dayReason, setDayReason] = useState<string | null>(null);
  const [days, setDays] = useState<ReturnType<typeof getAdjacentDayStarts>>({ previous: null, next: null });

  const handleOpenChange = (open: boolean) => {
    const rundown = queryClient.getQueryData<Rundown>(getRundownCacheKey(rundownId));
    if (!open || !rundown) return;
    const { entries, flatOrder } = rundown;
    setFixes(canFixTiming ? getTimingFixes(eventId, entries, flatOrder, selectedEventId) : noFixes);
    if (newDay === null) return;
    setDayReason(getNewDayReason(eventId, entries, flatOrder));
    setDays(getAdjacentDayStarts(rundown, newDay));
  };

  const fixes: DropdownMenuOption[] = [];
  if (resizePrevious || (link && newDay === null)) {
    fixes.push({ type: 'header', label: `Previous: ${previousName}` });
  }
  if (resizePrevious) {
    fixes.push({
      type: 'item',
      label: `${gap < 0 ? 'Shorten' : 'Extend'} previous to ${formatDuration(resizePrevious.duration ?? 0, false)}`,
      // it may have been loaded since the menu opened
      disabled: resizePrevious.id === selectedEventId,
      onClick: () => updateEntry(resizePrevious),
    });
  }
  if (start) {
    fixes.push({
      type: 'item',
      label: `Start at ${formatShortTime(start.timeStart ?? 0)}`,
      onClick: () => updateEntry(start),
    });
  }
  if (link) {
    fixes.push({ type: 'item', label: 'Link to previous', onClick: () => updateEntry(link) });
  }

  const items: DropdownMenuOption[] = [];
  if (newDay === null) {
    items.push(...fixes);
    if (fixes.length === 0) {
      items.push({ type: 'item', label: 'No quick fix, edit the times', disabled: true, onClick: () => undefined });
    }
  } else {
    if (dayReason) items.push({ type: 'header', label: dayReason, wrap: true });
    if (fixes.length > 0) items.push(...fixes, { type: 'divider' });
    items.push(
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
    );
  }

  return (
    <DropdownMenu className={style.menuTrigger} onOpenChange={handleOpenChange} items={items}>
      {label}
      <IoChevronDown className={style.caret} />
    </DropdownMenu>
  );
}
