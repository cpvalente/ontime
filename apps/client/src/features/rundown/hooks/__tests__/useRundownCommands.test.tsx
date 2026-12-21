// @vitest-environment happy-dom
import { type Rundown } from 'ontime-types';
import { createEvent } from 'ontime-utils';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import * as rundownScope from '../../../../common/context/RundownScopeContext';
import type { EntryActions } from '../../../../common/hooks/useEntryAction';
import { useEntryCopy } from '../../../../common/stores/entryCopyStore';
import { createEventSelectionStore } from '../../../../common/stores/eventSelectionStore';
import { useRundownCommands } from '../useRundownCommands';

const pasteEntries = vi.fn(() => Promise.resolve(['pasted-1', 'pasted-2']));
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
      entries: { a: createEvent({ id: 'a' })!, b: createEvent({ id: 'b' })! },
      flatOrder: ['a', 'b'],
      entryActions: {
        getEntryById: (id: string) => rundown.entries[id],
        pasteEntries,
        reorderEntry,
      } as unknown as EntryActions,
      selectEntry: vi.fn(),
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
  it.each(['copy', 'cut'] as const)('pastes a %s from another rundown as a copy, read from there', async (mode) => {
    useEntryCopy.getState().setEntryCopyIds(['copied'], 'source', mode);
    await run(({ insertCopyAtId }) => insertCopyAtId('a'));
    expect(pasteEntries).toHaveBeenCalledWith({
      fromRundownId: 'source',
      ids: ['copied'],
      after: 'a',
      before: undefined,
    });
    expect(reorderEntry).not.toHaveBeenCalled();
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
});
