import { type Split, minutes } from './split.js';

/** the entry sits mid-group, so coming back where it was differs from being appended */
export const deleteThenEdit = {
  title: 'an entry deleted on one side and edited later on the other comes back with the edit',
  base: 'allEntryTypes',
  a: [{ at: minutes(5), method: 'DELETE', path: '/data/rundowns/main/entries', body: { ids: ['keynote-done'] } }],
  b: [
    {
      at: minutes(20),
      method: 'PUT',
      path: '/data/rundowns/main/entry',
      body: { id: 'keynote-done', title: 'Keynote wrap' },
    },
  ],
  expectedHeal: {
    conflicts: [{ entry: 'keynote-done', kept: 'b', by: 'newer' }],
    groups: { opening: ['keynote', 'keynote-done', 'stage-reset', 'panel', 'panel-qa'] },
  },
} satisfies Split;
