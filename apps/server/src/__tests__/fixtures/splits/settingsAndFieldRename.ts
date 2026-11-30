import { type Split, minutes } from './split.js';

/**
 * Renaming the Video field rewrites its key in every entry holding a value, so those entries change on A
 * B's edit to welcome conflicts with the rename and is lost to it
 * B's value on keynote, which A's rename did not touch, is kept under the old key and has no field after heal
 */
export const settingsAndFieldRename = {
  title: 'settings edited on both sides keep the later section, a renamed custom field drops values under the old key',
  base: 'allEntryTypes',
  a: [
    { at: minutes(5), method: 'PATCH', path: '/data/settings', body: { timeFormat: '12' } },
    { at: minutes(15), method: 'PUT', path: '/data/custom-fields/Video', body: { label: 'Clip' } },
  ],
  b: [
    {
      at: minutes(8),
      method: 'PUT',
      path: '/data/rundowns/main/entry',
      body: { id: 'welcome', custom: { Video: 'Walk-on music' } },
    },
    {
      at: minutes(10),
      method: 'PUT',
      path: '/data/rundowns/main/entry',
      body: { id: 'keynote', custom: { Video: 'Keynote sting' } },
    },
    { at: minutes(20), method: 'PATCH', path: '/data/settings', body: { language: 'de' } },
  ],
  expectedHeal: {
    conflicts: [
      { entry: 'welcome', kept: 'a', by: 'newer' },
      { section: 'settings', kept: 'b', by: 'newer' },
    ],
  },
} satisfies Split;
