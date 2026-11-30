import { type Split, minutes } from './split.js';

export const oneSideEdits = {
  title: 'an entry edited on one side only is taken as is',
  base: 'allEntryTypes',
  a: [
    {
      at: minutes(5),
      method: 'PUT',
      path: '/data/rundowns/main/entry',
      body: { id: 'keynote', title: 'Opening keynote' },
    },
  ],
  b: [],
  expectedHeal: { conflicts: [] },
} satisfies Split;
