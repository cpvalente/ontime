// @vitest-environment happy-dom
import { createEvent } from 'ontime-utils';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import * as rundownScope from '../../../../common/context/RundownScopeContext';
import type { EntryActions } from '../../../../common/hooks/useEntryAction';
import { useEntryCopy } from '../../../../common/stores/entryCopyStore';
import { useRundownCommands } from '../useRundownCommands';

const pasteEntries = vi.fn();
const reorderEntry = vi.fn(() => Promise.resolve());

async function pasteIntoTarget() {
  let paste: (atId: string) => void = () => {};
  function Harness() {
    const { insertCopyAtId } = useRundownCommands({
      entries: { here: createEvent({ id: 'here' })! },
      flatOrder: ['here'],
      entryActions: { pasteEntries, reorderEntry } as unknown as EntryActions,
      selectEntry: vi.fn(),
      handleCollapseGroup: vi.fn(),
    });
    paste = insertCopyAtId;
    return null;
  }

  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Harness />));
  paste('here');
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
}

beforeEach(() => {
  vi.clearAllMocks();
  // a spy rather than a module mock, client test files share their modules
  vi.spyOn(rundownScope, 'useRundownScope').mockReturnValue({
    rundownId: 'target',
  } as rundownScope.RundownScopeValue);
});

afterEach(() => {
  vi.restoreAllMocks();
});

it.each(['copy', 'cut'] as const)('pastes a %s from another rundown as a copy, read from there', async (mode) => {
  useEntryCopy.getState().setEntryCopyId('copied', 'source', mode);
  await pasteIntoTarget();
  expect(pasteEntries).toHaveBeenCalledWith({
    fromRundownId: 'source',
    ids: ['copied'],
    after: 'here',
    before: undefined,
  });
  expect(reorderEntry).not.toHaveBeenCalled();
});
