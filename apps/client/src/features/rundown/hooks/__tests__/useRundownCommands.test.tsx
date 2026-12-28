// @vitest-environment happy-dom
import type { Rundown } from 'ontime-types';
import { createEvent } from 'ontime-utils';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import * as rundownScope from '../../../../common/context/RundownScopeContext';
import type { EntryActions } from '../../../../common/hooks/useEntryAction';
import { useEntryCopy } from '../../../../common/stores/entryCopyStore';
import { createEventSelectionStore } from '../../../../common/stores/eventSelectionStore';
import { useRundownCommands } from '../useRundownCommands';

const pasteEntries = vi.fn(() => Promise.resolve(['pasted-1', 'pasted-2']));
const moveEntries = vi.fn(() => Promise.resolve(['pasted-1']));
const reorderEntry = vi.fn(() => Promise.resolve());

// the rundown already has the entries the paste answers with
const flatOrder = ['a', 'b', 'pasted-1', 'pasted-2'];
const rundown = {
  id: 'target',
  flatOrder,
  entries: Object.fromEntries(flatOrder.map((id) => [id, createEvent({ id })!])),
} as unknown as Rundown;

let selectionStore: ReturnType<typeof createEventSelectionStore>;

async function run(command: (commands: ReturnType<typeof useRundownCommands>) => unknown) {
  let commands: ReturnType<typeof useRundownCommands>;
  function Harness() {
    commands = useRundownCommands({
      entries: { a: createEvent({ id: 'a' })!, b: { ...createEvent({ id: 'b' })!, parent: 'group' } },
      flatOrder: ['a', 'b'],
      entryActions: {
        getEntryById: (id: string) => rundown.entries[id],
        moveEntries,
        pasteEntries,
        reorderEntry,
      } as unknown as EntryActions,
      handleCollapseGroup: vi.fn(),
    });
    return null;
  }

  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Harness />));
  await command(commands!);
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
}

beforeEach(() => {
  vi.clearAllMocks();
  selectionStore = createEventSelectionStore(() => rundown);
  // a spy rather than a module mock, client test files share their modules
  vi.spyOn(rundownScope, 'useRundownScope').mockReturnValue({
    rundownId: 'target',
    selectionStore,
  } as rundownScope.RundownScopeValue);
});

afterEach(() => {
  vi.restoreAllMocks();
  useEntryCopy.getState().setEntryCopyIds([], null);
});

describe('insertCopyAtId()', () => {
  it.each([
    ['copies', 'copy', pasteEntries, moveEntries, ['copied']],
    ['moves a cut', 'cut', moveEntries, pasteEntries, []],
  ] as const)('%s from another rundown, read from there', async (_case, mode, used, unused, clipboard) => {
    useEntryCopy.getState().setEntryCopyIds(['copied'], 'source', mode);
    await run(({ insertCopyAtId }) => insertCopyAtId('a'));
    expect(used).toHaveBeenCalledWith({
      fromRundownId: 'source',
      ids: ['copied'],
      after: 'a',
      before: undefined,
    });
    expect(unused).not.toHaveBeenCalled();
    expect(reorderEntry).not.toHaveBeenCalled();
    // what was moved is no longer there to paste again
    expect(useEntryCopy.getState().entryCopyIds).toStrictEqual(clipboard);
  });

  it('keeps a cut on the clipboard when the move fails', async () => {
    moveEntries.mockResolvedValueOnce([]);
    useEntryCopy.getState().setEntryCopyIds(['cut'], 'source', 'cut');
    await run(({ insertCopyAtId }) => insertCopyAtId('a'));
    expect(useEntryCopy.getState().entryCopyIds).toStrictEqual(['cut']);
  });

  it.each([
    ['after its last', false, { after: 'b', before: undefined }],
    ['before its first', true, { after: undefined, before: 'a' }],
  ])('pastes a selection of several %s entry, not inside it', async (_case, above, placement) => {
    // a shift range leaves the cursor on the entry it started from
    selectionStore.setState({ selectedEvents: new Set(['a', 'b']), cursor: 'a' });
    useEntryCopy.getState().setEntryCopyIds(['a', 'b'], 'target');
    await run(({ insertCopyAtId }) => insertCopyAtId('a', above));
    expect(pasteEntries).toHaveBeenCalledWith(expect.objectContaining(placement));
  });

  it('moves a cut within its own rundown', async () => {
    useEntryCopy.getState().setEntryCopyIds(['a'], 'target', 'cut');
    await run(({ insertCopyAtId }) => insertCopyAtId('b'));
    expect(reorderEntry).toHaveBeenCalledWith('a', 'b', 'after');
    expect(pasteEntries).not.toHaveBeenCalled();
  });

  it('selects and reveals the last pasted entry, so the next paste follows', async () => {
    const reveal = vi.fn();
    selectionStore.getState().setScrollHandler(reveal);
    useEntryCopy.getState().setEntryCopyIds(['a', 'b'], 'target');
    await run(({ insertCopyAtId }) => insertCopyAtId('a'));
    expect(selectionStore.getState().cursor).toBe('pasted-2');
    expect(reveal).toHaveBeenCalledWith('pasted-2');
  });

  it('leaves the cursor where the user moved it while the paste was on its way', async () => {
    pasteEntries.mockImplementationOnce(async () => {
      selectionStore.getState().setSelectedEvents({ id: 'b', index: 1, selectMode: 'click' });
      return ['pasted-1'];
    });
    useEntryCopy.getState().setEntryCopyIds(['a'], 'target');
    await run(({ insertCopyAtId }) => insertCopyAtId('a'));
    expect(selectionStore.getState().cursor).toBe('b');
  });
});
