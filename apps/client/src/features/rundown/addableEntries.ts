import { SupportedEntry } from 'ontime-types';

/** The entries which a user can add, in the order the menus show them */
export const addableEntries = [
  { type: SupportedEntry.Event, label: 'Event', shortcutKey: 'E' },
  { type: SupportedEntry.Group, label: 'Group', shortcutKey: 'G' },
  { type: SupportedEntry.Milestone, label: 'Milestone', shortcutKey: 'M' },
  { type: SupportedEntry.Delay, label: 'Delay', shortcutKey: 'D' },
];

/** Only the list shows a delay without a value, and takes typing in it */
export const entriesWithoutDelay = addableEntries.filter(({ type }) => type !== SupportedEntry.Delay);
