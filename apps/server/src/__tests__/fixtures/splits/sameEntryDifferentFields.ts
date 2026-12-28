import { type Split, minutes } from './split.js';

export const sameEntryDifferentFields = {
  title: 'an entry edited on both sides in different fields keeps the later version whole',
  base: 'allEntryTypes',
  a: [
    {
      at: minutes(5),
      method: 'PUT',
      path: '/data/rundowns/main/entry',
      body: { id: 'panel', title: 'Industry panel' },
    },
  ],
  b: [
    { at: minutes(10), method: 'PUT', path: '/data/rundowns/main/entry', body: { id: 'panel', note: 'Four chairs' } },
  ],
  expectedHeal: { conflicts: [{ entry: 'panel', kept: 'b', by: 'newer' }] },
} satisfies Split;
