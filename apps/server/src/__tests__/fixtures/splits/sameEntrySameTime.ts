import { type Split, minutes } from './split.js';

export const sameEntrySameTime = {
  title: 'an entry edited on both sides at the same time keeps the version of the higher node id',
  base: 'allEntryTypes',
  a: [
    { at: minutes(5), method: 'PUT', path: '/data/rundowns/main/entry', body: { id: 'awards', title: 'Awards night' } },
  ],
  b: [
    { at: minutes(5), method: 'PUT', path: '/data/rundowns/main/entry', body: { id: 'awards', title: 'Prize giving' } },
  ],
  expectedHeal: { conflicts: [{ entry: 'awards', kept: 'b', by: 'nodeId' }] },
} satisfies Split;
