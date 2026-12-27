// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import * as eventSelection from '../../useEventSelection';
import { useRundownKeyboard } from '../useRundownKeyboard';

const cloneEntry = vi.fn();

function Panel({ enabled }: { enabled: boolean }) {
  useRundownKeyboard({
    enabled,
    cursor: 'entry',
    commands: {
      selectEntry: vi.fn(),
      selectGroup: vi.fn(),
      selectEdge: vi.fn(),
      selectPage: vi.fn(),
      cloneEntry,
      moveEntry: vi.fn(),
      deleteAtCursor: vi.fn(),
      insertCopyAtId: vi.fn(),
    },
    insertEntry: vi.fn(),
    delayFromEntry: vi.fn(),
    clearSelectedEvents: vi.fn(),
    setEntryCopyIds: vi.fn(),
    jumpToCurrent: vi.fn(),
    followMove: vi.fn(),
    editEntry: vi.fn(),
  });
  return null;
}

let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  cloneEntry.mockClear();
  // a spy rather than a module mock, client test files share their modules
  vi.spyOn(eventSelection, 'useEventSelection').mockReturnValue(vi.fn());
  root = createRoot(document.createElement('div'));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderPanel(enabled: boolean, mode = 'edit') {
  root.render(
    <MemoryRouter key={mode} initialEntries={[`/editor?mode=${mode}`]}>
      <Panel enabled={enabled} />
    </MemoryRouter>,
  );
}

function pressClone() {
  document.documentElement.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'd', code: 'KeyD', ctrlKey: true, bubbles: true }),
  );
}

describe('useRundownKeyboard', () => {
  it('handles shortcuts only while its panel owns the keyboard', async () => {
    await act(async () => renderPanel(true));
    pressClone();
    expect(cloneEntry).toHaveBeenCalledWith('entry');

    await act(async () => renderPanel(false));
    pressClone();
    expect(cloneEntry).toHaveBeenCalledTimes(1);

    await act(async () => renderPanel(true));
    pressClone();
    expect(cloneEntry).toHaveBeenCalledTimes(2);
  });

  it('does not arrange the rundown in Run', async () => {
    await act(async () => renderPanel(true, 'run'));
    pressClone();
    expect(cloneEntry).not.toHaveBeenCalled();
  });
});
