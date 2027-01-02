import { CustomFields, OntimeEvent, OntimeGroup, Playback, RefetchKey, Rundown } from 'ontime-types';
import { MILLIS_PER_MINUTE } from 'ontime-utils';

import { sendRefetch } from '../../../adapters/WebsocketAdapter.js';
import { runtimeService } from '../../../services/runtime-service/runtime.service.js';
import { getState } from '../../../stores/runtimeState.js';
import {
  makeCustomField,
  makeOntimeDelay,
  makeOntimeEvent,
  makeOntimeGroup,
  makeRundown,
} from '../__mocks__/rundown.mocks.js';
import { getCurrentRundown } from '../rundown.dao.js';
import {
  cloneEntry,
  deleteCustomField,
  deleteEntries,
  editCustomField,
  editEntry,
  initRundown,
  pasteEntries,
  replaceRundown,
  ungroupEntries,
} from '../rundown.service.js';

/**
 * Exercises the rundown service against the real runtime,
 * asserting on the runtime as soon as the rundown mutation resolves
 */

/** captures what the runtime broadcasts to clients */
const broadcast = vi.hoisted(() => ({ sent: [] as Array<Record<string, unknown>> }));

vi.mock('../../../stores/EventStore.js', () => ({
  eventStore: {
    createBatch: () => {
      const patch: Record<string, unknown> = {};
      return {
        add: (key: string, value: unknown) => {
          patch[key] = value;
        },
        send: () => {
          if (Object.keys(patch).length > 0) broadcast.sent.push(patch);
        },
      };
    },
  },
}));

const stored = vi.hoisted(() => ({ rundowns: {} as Record<string, Rundown> }));

vi.mock('../../../classes/data-provider/DataProvider.js', async () => {
  const { defaultPhaseThresholds } = await import('ontime-utils');
  return {
    getDataProvider: () => ({
      getRundown: (id: string) => stored.rundowns[id],
      setRundown: vi.fn<(id: string, rundown: Rundown) => Promise<void>>(async (id, rundown) => {
        stored.rundowns[id] = rundown;
      }),
      getProjectRundowns: () => stored.rundowns,
      getCustomFields: () => [],
      getSettings: () => ({ phaseThresholds: defaultPhaseThresholds }),
      getTeleprompterSettings: () => ({ script: 'note', charsPerLine: 32, heading: 'title' }),
      setCustomFields: vi.fn<(customFields: CustomFields) => Promise<CustomFields>>(
        async (customFields) => customFields,
      ),
    }),
  };
});

// the timer owns a setInterval, we drive the runtime state without it
vi.mock('../../../services/runtime-service/tickingTimer.js', () => ({
  createTickingTimer: () => ({ start() {}, stop() {}, scheduleBoundary() {} }),
}));

vi.mock('../../../adapters/WebsocketAdapter.js', () => ({ sendRefetch: vi.fn<typeof sendRefetch>() }));
vi.mock('../../../services/app-state-service/appState.service.js', () => ({
  setLastLoadedRundown: vi.fn<() => Promise<void>>(async () => {}),
}));
vi.mock('../../../services/restore-service/restore.service.js', () => ({
  restoreService: { save: vi.fn<() => Promise<void>>(async () => {}) },
}));
vi.mock('../../automation/automation.service.js', () => ({ triggerAutomations: vi.fn<() => void>() }));
vi.mock('../../report/report.service.js', () => ({ triggerReportEntry: vi.fn<() => void>() }));

async function playRundown(rundown: Rundown, customFields: CustomFields = []) {
  await initRundown(rundown, customFields);
  runtimeService.startById('a');
  expect(getState().timer.playback).toBe(Playback.Play);
  broadcast.sent = [];
}

const eventA = { id: 'a', timeStart: 0, timeEnd: 10 * MILLIS_PER_MINUTE, duration: 10 * MILLIS_PER_MINUTE };
const eventB = {
  id: 'b',
  timeStart: 10 * MILLIS_PER_MINUTE,
  timeEnd: 20 * MILLIS_PER_MINUTE,
  duration: 10 * MILLIS_PER_MINUTE,
};

describe('rundown changes update the runtime', () => {
  beforeAll(() => {
    // the runtime listens for changes once initialised
    runtimeService.init(null);
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime('jan 1 00:05');
  });

  afterEach(() => {
    runtimeService.stop();
    // send the queued refetches, so they do not carry over into the next test
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('stops playback and broadcasts it when the loaded event is deleted', async () => {
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: { a: makeOntimeEvent(eventA), b: makeOntimeEvent(eventB) },
        order: ['a', 'b'],
      }),
    );

    await deleteEntries('loaded', ['a']);

    // the event which moved into the deleted slot must not inherit the running timer
    expect(getState().eventNow).toBeNull();
    expect(getState().timer.playback).toBe(Playback.Stop);
    // clients are told in the same call, not on the next timer tick
    expect(broadcast.sent).toContainEqual(expect.objectContaining({ eventNow: null }));
  });

  it('updates the runtime before clients are told to refetch the rundown', async () => {
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: { a: makeOntimeEvent(eventA), b: makeOntimeEvent(eventB) },
        order: ['a', 'b'],
      }),
    );
    vi.mocked(sendRefetch).mockClear();

    await editEntry('loaded', { id: 'a', title: 'Edited' });

    expect(getState().eventNow).toMatchObject({ title: 'Edited' });
    expect(sendRefetch).not.toHaveBeenCalled();

    await vi.runOnlyPendingTimersAsync();
    expect(sendRefetch).toHaveBeenCalledWith(RefetchKey.Rundown, expect.any(Number), 'loaded');
  });

  it('keeps playback running when the loaded event is edited', async () => {
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: { a: makeOntimeEvent(eventA), b: makeOntimeEvent(eventB) },
        order: ['a', 'b'],
      }),
    );

    await editEntry('loaded', { id: 'a', title: 'Edited' });

    expect(getState().timer.playback).toBe(Playback.Play);
    expect(getState().eventNow).toMatchObject({ id: 'a', title: 'Edited' });
  });

  it('clears the group when the loaded event is ungrouped', async () => {
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: {
          group: makeOntimeGroup({ id: 'group', entries: ['a', 'b'] }),
          a: makeOntimeEvent({ ...eventA, cue: 'a', parent: 'group' }),
          b: makeOntimeEvent({ ...eventB, parent: 'group' }),
        },
        order: ['group'],
      }),
    );
    expect(getState().groupNow?.id).toBe('group');
    expect(getState().offset.expectedGroupEnd).not.toBeNull();

    await ungroupEntries('loaded', 'group');

    expect(getState().groupNow).toBeNull();
    expect(getState().eventNow?.parent).toBeNull();
    expect(getState().offset.expectedGroupEnd).toBeNull();
  });

  it('updates the loaded event when a custom field is renamed or deleted', async () => {
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: { a: makeOntimeEvent({ ...eventA, custom: { old: 'value' } }), b: makeOntimeEvent(eventB) },
        order: ['a', 'b'],
      }),
      [makeCustomField({ label: 'old' })],
    );

    await editCustomField('old', { label: 'renamed' });
    expect(getState().eventNow?.custom).toEqual({ renamed: 'value' });

    await deleteCustomField('renamed');
    expect(getState().eventNow?.custom).toEqual({});
  });

  it('updates the next event when a delay before it is cloned', async () => {
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: {
          a: makeOntimeEvent(eventA),
          delay: makeOntimeDelay({ id: 'delay', duration: 5 * MILLIS_PER_MINUTE }),
          b: makeOntimeEvent(eventB),
        },
        order: ['a', 'delay', 'b'],
      }),
    );
    expect(getState().eventNext).toMatchObject({ id: 'b', delay: 5 * MILLIS_PER_MINUTE });

    await cloneEntry('loaded', 'delay', { after: 'delay' });

    expect(getState().eventNext).toMatchObject({ id: 'b', delay: 10 * MILLIS_PER_MINUTE });
  });

  it('keeps playback running when the loaded rundown is replaced with one which keeps the loaded event', async () => {
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: { a: makeOntimeEvent(eventA), b: makeOntimeEvent(eventB) },
        order: ['a', 'b'],
      }),
    );

    await replaceRundown(
      'loaded',
      makeRundown({
        id: 'loaded',
        entries: {
          a: makeOntimeEvent({ ...eventA, title: 'Replaced' }),
          c: makeOntimeEvent({ ...eventB, id: 'c' }),
        },
        order: ['a', 'c'],
      }),
    );

    expect(getState().timer.playback).toBe(Playback.Play);
    expect(getState().eventNow).toMatchObject({ id: 'a', title: 'Replaced' });
    expect(getState().eventNext).toMatchObject({ id: 'c' });
  });

  it('stops playback when the loaded rundown is replaced with one without the loaded event', async () => {
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: { a: makeOntimeEvent(eventA), b: makeOntimeEvent(eventB) },
        order: ['a', 'b'],
      }),
    );

    await replaceRundown(
      'loaded',
      makeRundown({ id: 'loaded', entries: { b: makeOntimeEvent(eventB) }, order: ['b'] }),
    );

    expect(getState().eventNow).toBeNull();
    expect(getState().timer.playback).toBe(Playback.Stop);
  });

  it('leaves playback untouched when a background rundown is replaced', async () => {
    stored.rundowns.background = makeRundown({ id: 'background' });
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: { a: makeOntimeEvent(eventA), b: makeOntimeEvent(eventB) },
        order: ['a', 'b'],
      }),
    );

    await replaceRundown(
      'background',
      makeRundown({ id: 'background', entries: { a: makeOntimeEvent({ ...eventA, title: 'Other' }) }, order: ['a'] }),
    );

    expect(getState().timer.playback).toBe(Playback.Play);
    expect(getState().eventNow?.title).not.toBe('Other');
    expect(broadcast.sent).toEqual([]);
  });
});

describe('pasting from another rundown', () => {
  beforeEach(() => {
    stored.rundowns.source = makeRundown({
      id: 'source',
      entries: {
        late: makeOntimeEvent({
          id: 'late',
          cue: 'late',
          timeStart: 80 * MILLIS_PER_MINUTE,
          timeEnd: 81 * MILLIS_PER_MINUTE,
          duration: MILLIS_PER_MINUTE,
        }),
        copied: makeOntimeGroup({ id: 'copied', title: 'copied', entries: ['inside'] }),
        inside: makeOntimeEvent({ id: 'inside', cue: 'inside', parent: 'copied' }),
      },
      order: ['late', 'copied'],
    });
  });

  it('keeps the given order, a group lands beside the group of a nested anchor', async () => {
    await playRundown(
      makeRundown({
        id: 'loaded',
        entries: {
          group: makeOntimeGroup({ id: 'group', entries: ['a'] }),
          a: makeOntimeEvent({ ...eventA, cue: 'a', parent: 'group' }),
        },
        order: ['group'],
      }),
    );

    const { rundown, pastedIds } = await pasteEntries('loaded', {
      fromRundownId: 'source',
      ids: ['late', 'copied'],
      after: 'a',
    });

    const [groupId, pastedGroupId] = rundown.order;
    expect(rundown.order).toHaveLength(2);
    const cuesIn = (id: string) =>
      (rundown.entries[id] as OntimeGroup).entries.map((entryId) => (rundown.entries[entryId] as OntimeEvent).cue);
    expect(groupId).toBe('group');
    expect(cuesIn(groupId)).toStrictEqual(['a', 'late']);
    expect(rundown.entries[pastedGroupId]).toMatchObject({ title: 'copied' });
    expect(cuesIn(pastedGroupId)).toStrictEqual(['inside']);
    expect(pastedIds).toStrictEqual([(rundown.entries[groupId] as OntimeGroup).entries[1], pastedGroupId]);
    expect(stored.rundowns.source.order).toStrictEqual(['late', 'copied']);
  });

  it('without an anchor goes to the end, so the running event stays on its day', async () => {
    await playRundown(makeRundown({ id: 'loaded', entries: { a: makeOntimeEvent(eventA) }, order: ['a'] }));

    const { rundown } = await pasteEntries('loaded', { fromRundownId: 'source', ids: ['late'] });

    expect(rundown.order[0]).toBe('a');
    expect(rundown.entries[rundown.order[1]]).toMatchObject({ cue: 'late' });
    expect(getState().eventNow?.dayOffset).toBe(0);
  });

  it('pastes nothing when one of the entries is gone', async () => {
    await playRundown(makeRundown({ id: 'loaded', entries: { a: makeOntimeEvent(eventA) }, order: ['a'] }));

    await expect(pasteEntries('loaded', { fromRundownId: 'source', ids: ['late', 'gone'] })).rejects.toThrow('gone');

    expect(getCurrentRundown().order).toStrictEqual(['a']);
  });
});
