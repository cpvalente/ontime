import { type Edit, type Split, hours, minutes } from './split.js';

const edit = (at: number, id: string, patch: object): Edit => ({
  at,
  method: 'PUT',
  path: '/data/rundowns/main/entry',
  body: { id, ...patch },
});
const add = (at: number, entry: object): Edit => ({
  at,
  method: 'POST',
  path: '/data/rundowns/main/entry',
  body: entry,
});

/** A edits last overall, but B's fix is the later change to the keynote */
export const longPrepSmallFix = {
  title: 'hours of preparation on one side and a small fix on the other conflict only in the entry both edited',
  base: 'allEntryTypes',
  a: [
    edit(minutes(20), 'keynote', { note: 'Speaker arrives at 08:30' }),
    add(hours(1), { id: 'sound-check', type: 'event', title: 'Sound check', before: 'doors' }),
    edit(hours(1) + minutes(20), 'welcome', { title: 'Welcome and housekeeping' }),
    {
      at: hours(2) + minutes(30),
      method: 'PATCH',
      path: '/data/rundowns/main/reorder',
      body: { entryId: 'curtain', destinationId: 'awards', order: 'before' },
    },
    add(hours(3), { id: 'breakouts', type: 'group', title: 'Breakouts', after: 'lunch' }),
    add(hours(3) + minutes(10), { id: 'breakout-a', type: 'event', title: 'Breakout A', parent: 'breakouts' }),
    add(hours(3) + minutes(15), { id: 'breakout-b', type: 'event', title: 'Breakout B', after: 'breakout-a' }),
    edit(hours(4), 'panel', { title: 'Industry panel' }),
    { at: hours(5), method: 'PATCH', path: '/data/settings', body: { timeFormat: '12' } },
    edit(hours(6), 'closing', { title: 'Closing remarks' }),
  ],
  b: [edit(minutes(30), 'keynote', { cue: 'K1' }), edit(minutes(40), 'workshop-b', { title: 'Workshop B, room 2' })],
  expectedHeal: { conflicts: [{ entry: 'keynote', kept: 'b', by: 'newer' }] },
} satisfies Split;
