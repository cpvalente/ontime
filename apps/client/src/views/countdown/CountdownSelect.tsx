import { EntryId, OntimeEvent, OntimeGroup, isOntimeGroup } from 'ontime-types';
import { PropsWithChildren, useMemo, useState } from 'react';
import { IoCheckmark } from 'react-icons/io5';
import { useNavigate } from 'react-router';

import Button from '../../common/components/buttons/Button';
import Input from '../../common/components/input/input/Input';
import { useIsLive } from '../../common/hooks/useSocket';
import { ExtendedEntry } from '../../common/utils/rundownMetadata';
import { cx } from '../../common/utils/styleUtils';
import { isTouchDevice } from '../../externals';
import { useTranslation } from '../../translation/TranslationProvider';
import ClockTime from '../common/clock-time/ClockTime';
import { getGroupColours } from '../common/group-colours/groupColours';
import { filterCandidates, getCandidateSections, makeSubscriptionsUrl } from './countdown.utils';

import './Countdown.scss';

interface CountdownSelectProps {
  events: ExtendedEntry<OntimeEvent | OntimeGroup>[];
  subscriptions: EntryId[];
  disableEdit: () => void;
}

export default function CountdownSelect({ events, subscriptions, disableEdit }: CountdownSelectProps) {
  // subscriptions to entries which no longer exist would be counted but cannot be seen
  const [selected, setSelected] = useState<EntryId[]>(() =>
    subscriptions.filter((id) => events.some((event) => event.id === id)),
  );
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const isLive = useIsLive();
  const { getLocalizedString } = useTranslation();

  const sections = useMemo(() => getCandidateSections(filterCandidates(events, query)), [events, query]);

  const toggleSelect = (entryIds: EntryId[], isSelected: boolean) => {
    setSelected((prev) => {
      const others = prev.filter((id) => !entryIds.includes(id));
      return isSelected ? [...others, ...entryIds] : others;
    });
  };

  /**
   * Creates a URL with the selected subscriptions
   * and navigates to it
   */
  const applySelection = () => {
    // entries may have been deleted while choosing
    const filteredSelected = selected.filter((id) => events.some((event) => event.id === id));
    const url = makeSubscriptionsUrl(window.location.href, filteredSelected);
    disableEdit();
    navigate(url.search.toString());
  };

  // make a copy of the selected array for quick lookup
  const selectedIds = new Set(selected);

  return (
    <div
      className='countdown-select'
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        // the first press clears the search, closing would lose the selection
        if (query) setQuery('');
        else disableEdit();
      }}
    >
      <div className='countdown-select__header'>
        <h2 className='countdown-select__title'>{getLocalizedString('countdown.choose_events')}</h2>
        <p className='countdown-select__hint'>{getLocalizedString('countdown.choose_hint')}</p>
        <Input
          type='search'
          // on a touch screen, its keyboard would cover the list
          autoFocus={!isTouchDevice}
          height='large'
          fluid
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={getLocalizedString('countdown.search')}
          aria-label={getLocalizedString('countdown.search')}
        />
      </div>

      <div className='list-container'>
        {sections.length === 0 && <p className='countdown-select__hint'>{getLocalizedString('countdown.no_match')}</p>}
        {sections.map(({ group, events: sectionEvents }) => (
          <div
            key={group?.id ?? sectionEvents[0].id}
            className={cx(['sub-section', group && 'sub-section--group'])}
            style={group ? getGroupColours(group.colour) : undefined}
          >
            {[...(group ? [group] : []), ...sectionEvents].map((entry) => (
              <SelectableEntry
                key={entry.id}
                entry={entry}
                isSelected={selectedIds.has(entry.id)}
                isLive={!isOntimeGroup(entry) && entry.isLoaded && isLive}
                isGroupedEvent={!isOntimeGroup(entry) && group !== null}
                onToggle={(isSelected) => toggleSelect([entry.id], isSelected)}
              >
                {isOntimeGroup(entry) && (
                  <TickEvents
                    group={entry.title}
                    areSelected={sectionEvents.every(({ id }) => selectedIds.has(id))}
                    onToggle={(areSelected) =>
                      toggleSelect(
                        sectionEvents.map(({ id }) => id),
                        areSelected,
                      )
                    }
                  />
                )}
              </SelectableEntry>
            ))}
          </div>
        ))}
      </div>

      <div className='countdown-select__footer'>
        <div className='selection-count'>
          {selected.length} {getLocalizedString('countdown.selected')}
        </div>
        <Button variant='subtle-white' size='large' onClick={() => setSelected([])} disabled={selected.length === 0}>
          {getLocalizedString('countdown.clear')}
        </Button>
        <Button variant='subtle-white' size='large' onClick={disableEdit}>
          {getLocalizedString('countdown.cancel_selection')}
        </Button>
        <Button variant='primary' size='large' disabled={events.length < 1} onClick={applySelection}>
          {getLocalizedString('countdown.save')}
        </Button>
      </div>
    </div>
  );
}

interface SelectableEntryProps {
  entry: ExtendedEntry<OntimeEvent | OntimeGroup>;
  isSelected: boolean;
  isLive: boolean;
  isGroupedEvent: boolean;
  onToggle: (isSelected: boolean) => void;
}

function SelectableEntry({
  entry,
  isSelected,
  isLive,
  isGroupedEvent,
  onToggle,
  children,
}: PropsWithChildren<SelectableEntryProps>) {
  const { getLocalizedString } = useTranslation();
  const isGroup = isOntimeGroup(entry);

  return (
    <div
      className={cx([
        'sub',
        isSelected && 'sub--selected',
        !isGroup && entry.skip && 'sub--skipped',
        isGroup && 'sub--group',
        isGroupedEvent && 'sub--in-group',
      ])}
    >
      <div className='sub__binder' style={{ '--user-color': entry.colour }} />
      <button
        type='button'
        role='checkbox'
        aria-checked={isSelected}
        className='sub__select'
        onClick={() => onToggle(!isSelected)}
      >
        <span className='sub__checkbox'>{isSelected && <IoCheckmark />}</span>
        <span className='sub__schedule'>
          {!isGroup && <span className='sub__cue'>{entry.cue}</span>}
          <ClockTime value={entry.timeStart} />
          →
          <ClockTime value={entry.timeEnd} />
          {!isGroup && entry.skip && <span className='sub__eyebrow'>{getLocalizedString('countdown.skipped')}</span>}
        </span>
        <span className='sub__title'>{entry.title || getLocalizedString('countdown.no_title')}</span>
      </button>
      {isLive && <span className='sub__tag'>{getLocalizedString('timeline.live')}</span>}
      {children}
    </div>
  );
}

interface TickEventsProps {
  group: string;
  areSelected: boolean;
  onToggle: (areSelected: boolean) => void;
}

function TickEvents({ group, areSelected, onToggle }: TickEventsProps) {
  const { getLocalizedString } = useTranslation();
  const label = getLocalizedString(areSelected ? 'countdown.untick_events' : 'countdown.tick_events');
  return (
    <button
      type='button'
      className='sub__select-events'
      aria-label={`${label}: ${group}`}
      onClick={() => onToggle(!areSelected)}
    >
      {label}
    </button>
  );
}
