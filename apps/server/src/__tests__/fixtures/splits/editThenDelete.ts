import { type Split, minutes } from './split.js';

export const editThenDelete = {
  title: 'an entry edited on one side and deleted later on the other stays deleted',
  base: 'allEntryTypes',
  a: [{ at: minutes(20), method: 'DELETE', path: '/data/rundowns/main/entries', body: { ids: ['awards'] } }],
  b: [
    {
      at: minutes(5),
      method: 'PUT',
      path: '/data/rundowns/main/entry',
      body: { id: 'awards', note: 'Trophies on the left' },
    },
  ],
  expectedHeal: { conflicts: [{ entry: 'awards', kept: 'a', by: 'newer' }] },
} satisfies Split;
