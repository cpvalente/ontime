// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

vi.mock('../../../../common/context/RundownScopeContext', () => ({ useRundownScope: () => ({ scopeId: 'left' }) }));
vi.mock('../../../../common/components/dropdown-menu/DropdownMenu', () => ({
  PositionedDropdownMenu: () => <div data-testid='context-menu' />,
}));

let root: Root;
let container: HTMLDivElement;
let RundownContextMenu: typeof import('../RundownContextMenu').RundownContextMenu;
let useContextMenuStore: typeof import('../RundownContextMenu').useContextMenuStore;

beforeAll(async () => {
  // test files share modules, a copy another file loaded would not see the mocks above
  vi.resetModules();
  ({ RundownContextMenu, useContextMenuStore } = await import('../RundownContextMenu'));
});

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useContextMenuStore.setState({ isOpen: false, scopeId: null });
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

async function openFrom(scopeId: string) {
  await act(async () => {
    useContextMenuStore.getState().setContextMenu({ x: 0, y: 0 }, [], scopeId);
    root.render(<RundownContextMenu />);
  });
  return container.querySelector('[data-testid="context-menu"]');
}

describe('RundownContextMenu', () => {
  it('opens in the scope which asked for it', async () => {
    expect(await openFrom('left')).not.toBeNull();
  });

  it('stays closed in another scope', async () => {
    expect(await openFrom('right')).toBeNull();
  });
});
