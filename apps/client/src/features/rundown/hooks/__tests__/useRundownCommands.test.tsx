// @vitest-environment happy-dom
import { createEvent } from 'ontime-utils';
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import type { EntryActions } from '../../../../common/hooks/useEntryAction';
import { useEntryCopy } from '../../../../common/stores/entryCopyStore';
import { useRundownCommands } from '../useRundownCommands';

vi.mock('../../../../common/context/RundownScopeContext', () => ({ useRundownScope: () => ({ rundownId: 'target' }) }));

const clone = vi.fn();
const reorderEntry = vi.fn(() => Promise.resolve());

/** pastes the clipboard after 'here' in the target rundown */
async function pasteIntoTarget() {
  let paste: (atId: string) => void = () => {};
  function Harness() {
    const { insertCopyAtId } = useRundownCommands({
      entries: { here: createEvent({ id: 'here' })! },
      flatOrder: ['here'],
      entryActions: { clone, reorderEntry } as unknown as EntryActions,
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
});

it('pastes a copy from another rundown, which the server reads from there', async () => {
  useEntryCopy.getState().setEntryCopyId('copied', 'source', 'copy');
  await pasteIntoTarget();
  expect(clone).toHaveBeenCalledWith('copied', { after: 'here', before: undefined, fromRundownId: 'source' });
});

it('does not move a cut entry to another rundown', async () => {
  useEntryCopy.getState().setEntryCopyId('copied', 'source', 'cut');
  await pasteIntoTarget();
  expect(clone).not.toHaveBeenCalled();
  expect(reorderEntry).not.toHaveBeenCalled();
});
