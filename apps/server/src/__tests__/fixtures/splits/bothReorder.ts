import { type Split, minutes } from './split.js';

/**
 * A's layout is the later one and has no place for workshop-d, which B added
 * Heal keeps A's layout and appends workshop-d to the end of its group
 * workshop-wrap is linked, so adding workshop-d before it moves its times and it counts as changed on B
 */
export const bothReorder = {
  title: 'a rundown reordered on both sides keeps the later layout, an entry added on the other side is its own unit',
  base: 'allEntryTypes',
  a: [
    {
      at: minutes(15),
      method: 'PATCH',
      path: '/data/rundowns/main/reorder',
      body: { entryId: 'curtain', destinationId: 'awards', order: 'before' },
    },
  ],
  b: [
    {
      at: minutes(10),
      method: 'PATCH',
      path: '/data/rundowns/main/reorder',
      body: { entryId: 'doors', destinationId: 'welcome', order: 'after' },
    },
    {
      at: minutes(12),
      method: 'POST',
      path: '/data/rundowns/main/entry',
      body: { id: 'workshop-d', type: 'event', title: 'Workshop D', after: 'workshop-c' },
    },
  ],
  expectedHeal: {
    conflicts: [{ layout: 'main', kept: 'a', by: 'newer' }],
    groups: { workshops: ['workshop-a', 'workshop-b', 'workshop-c', 'workshop-wrap', 'workshop-d'] },
  },
} satisfies Split;
