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
  flatOrder: ['past', 'group', 'live', 'delay', 'next', 'later', 'laterGroup', 'nested'],
  entries: { laterGroup: { type: 'group', entries: ['nested'] } },
} as unknown as Rundown;
vi.mock('../../api-data/rundown/rundown.dao.js', () => ({
  getCurrentRundownId: () => 'loaded',
  getProcessedRundown: () => rundown,
}));

const { getEditEffect, getStructureEffect, includesLive, onLoadedRundown } = await import('../mcp.guard.js');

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

describe('getStructureEffect()', () => {
  beforeEach(() => {
    state.eventNow = { id: 'live', parent: 'group' };
    state.eventNext = { id: 'next', parent: null };
  });

  type Touched = Parameters<typeof getStructureEffect>[1];
  const change = (touched: Touched, rundownId?: string) => getStructureEffect(rundownId, touched, 'changes');

  it.each<[string, Touched]>([
    ['adding at the end', [{}]],
    ['adding right after the next event', [{ after: 'next' }]],
    ['adding before a later entry', [{ before: 'later' }]],
    ['changing later entries', ['later', 'laterGroup', 'nested']],
    ['moving a later entry behind a group', ['later', { after: 'laterGroup' }]],
  ])('leaves %s free', (_case, touched) => {
    expect(change(touched)).toBeNull();
  });

  it.each<[string, Touched]>([
    ['adding before the next event', [{ before: 'next' }]],
    ['adding at the start', [{ before: true }]],
    ['adding after the live event', [{ after: 'live' }]],
    ['changing the next event', ['later', 'next']],
    ['changing a past entry', ['past']],
    ['moving a later entry before the next event', ['later', { after: 'delay' }]],
    ['an entry which does not exist', ['gone']],
    ['a place which does not exist', [{ after: 'gone' }]],
  ])('asks first for %s', (_case, touched) => {
    expect(change(touched)).toBe('changes');
    expect(change(touched, 'background')).toBeNull();
  });

  it('asks first when nothing is next, as a new entry could become the next one', () => {
    state.eventNext = null;
    expect(change([{}])).toBe('changes');
  });

  it('protects the live event when roll goes back to the start for the next one', () => {
    state.eventNow = { id: 'later', parent: null };
    state.eventNext = { id: 'live', parent: 'group' };
    expect(change(['later'])).toBe('changes');
    expect(change(['nested'])).toBeNull();
  });

  it('knows that deleting the live event or its group stops playback', () => {
    expect(includesLive(['group'])).toBe(true);
    expect(includesLive(['later'])).toBe(false);
  });
});
