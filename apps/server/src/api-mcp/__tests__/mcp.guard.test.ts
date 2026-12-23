import type { Rundown } from 'ontime-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { EntryFieldArgs } from '../mcp.schema.js';

const state = vi.hoisted(() => ({
  timer: { playback: 'play' },
  eventNow: { id: 'live', parent: 'group' } as { id: string; parent: string | null } | null,
  eventNext: { id: 'next', parent: null } as { id: string; parent: string | null } | null,
}));
vi.mock('../../stores/runtimeState.js', () => ({ getState: () => state }));

const rundown = {
  id: 'loaded',
  flatOrder: ['past', 'group', 'live', 'delay', 'next', 'later'],
} as unknown as Rundown;
vi.mock('../../api-data/rundown/rundown.dao.js', () => ({
  getCurrentRundownId: () => 'loaded',
  getProcessedRundown: () => rundown,
}));

const { getEditEffect, onLoadedRundown } = await import('../mcp.guard.js');

describe('getEditEffect()', () => {
  beforeEach(() => {
    state.eventNext = { id: 'next', parent: null };
  });

  const edit = (id: string, fields: EntryFieldArgs, rundownId?: string) => getEditEffect(rundownId, [id], fields);

  it.each<[string, string, EntryFieldArgs]>([
    ['the live event', 'live', { title: 'New' }],
    ['the next event', 'next', { title: 'New' }],
    ['the group of the live event', 'group', { colour: '#fff' }],
    ['a cue further down', 'later', { cue: '12' }],
    ['the schedule before the next event', 'delay', { duration: 60_000 }],
  ])('shows an edit of %s on air', (_case, id, fields) => {
    expect(edit(id, fields)).not.toBeNull();
    expect(edit(id, fields, 'loaded')).not.toBeNull();
  });

  it.each<[string, string, EntryFieldArgs]>([
    ['the schedule after the next event', 'later', { duration: 60_000, skip: true }],
    ['the title of a past event', 'past', { title: 'New' }],
    ['an entry which does not exist', 'gone', { cue: '12' }],
  ])('leaves an edit of %s free', (_case, id, fields) => {
    expect(edit(id, fields)).toBeNull();
  });

  it('counts a schedule change anywhere when nothing is next, as it could create the next event', () => {
    state.eventNext = null;
    expect(edit('later', { skip: false })).not.toBeNull();
  });

  it('leaves a background rundown free to edit', () => {
    expect(edit('live', { title: 'New' }, 'background')).toBeNull();
    expect(onLoadedRundown('background', 'adds an entry')).toBeNull();
    expect(onLoadedRundown(undefined, 'adds an entry')).toBe('adds an entry');
  });
});
