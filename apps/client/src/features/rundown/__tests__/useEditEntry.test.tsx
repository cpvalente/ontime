// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { AppMode } from '../../../ontimeConfig';

let editorMode: AppMode;
let hasSplit: boolean;
const setEditorMode = vi.fn();
const openSide = vi.fn();
const setEditableEntry = vi.fn();
const setSelectedEvents = vi.fn();
const selectAndReveal = vi.fn();

vi.mock('../../../common/context/RundownScopeContext', () => ({
  useRundownScope: () => ({ rundownId: 'rundown', scopeId: 'scope' }),
}));
vi.mock('../../../views/cuesheet/cuesheet-edit-modal/useEditModal', () => ({
  useEditModal: (select: (state: unknown) => unknown) => select({ setEditableEntry }),
}));
vi.mock('../../../views/editor/useSidePanel', () => ({ useSidePanel: () => ({ open: openSide }) }));
vi.mock('../../../views/editor/useSplitRundown', () => ({ useSplitRundown: () => ({ hasSplit }) }));
vi.mock('../useEditorFollowMode', () => ({ useEditorFollowMode: () => ({ editorMode, setEditorMode }) }));
vi.mock('../useEventSelection', () => ({
  useEventSelection: (select: (state: unknown) => unknown) => select({ setSelectedEvents }),
}));
vi.mock('../useSelectAndRevealEntry', () => ({ useSelectAndRevealEntry: () => selectAndReveal }));

let root: Root;
let useEditEntry: typeof import('../useEditEntry').useEditEntry;

beforeAll(async () => {
  // test files share modules, a copy another file loaded would not see the mocks above
  vi.resetModules();
  ({ useEditEntry } = await import('../useEditEntry'));
});

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.clearAllMocks();
  editorMode = AppMode.Run;
  hasSplit = false;
  root = createRoot(document.createElement('div'));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

async function edit() {
  let editEntry: ReturnType<typeof useEditEntry> | undefined;
  function Harness() {
    editEntry = useEditEntry();
    return null;
  }
  await act(async () => root.render(<Harness />));
  editEntry?.('event', 2);
}

describe('useEditEntry()', () => {
  it('opens the modal in Run, without leaving it or scrolling away from the live event', async () => {
    await edit();
    expect(setEditableEntry).toHaveBeenCalledExactlyOnceWith('event', 'rundown', 'scope');
    expect(setSelectedEvents).toHaveBeenCalledExactlyOnceWith({ id: 'event', index: 2, selectMode: 'click' });
    expect(setEditorMode).not.toHaveBeenCalled();
    expect(selectAndReveal).not.toHaveBeenCalled();
  });

  it('opens the side in Edit', async () => {
    editorMode = AppMode.Edit;
    await edit();
    expect(openSide).toHaveBeenCalledOnce();
    expect(setEditableEntry).not.toHaveBeenCalled();
  });

  it('opens the modal in Edit when a split takes the place of the side', async () => {
    editorMode = AppMode.Edit;
    hasSplit = true;
    await edit();
    expect(setEditableEntry).toHaveBeenCalledOnce();
    expect(openSide).not.toHaveBeenCalled();
  });
});
