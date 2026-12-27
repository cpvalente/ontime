// @vitest-environment happy-dom
import { OntimeDelay, SupportedEntry } from 'ontime-types';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

let isActiveScope = true;

vi.mock('../../../../common/context/RundownScopeContext', () => ({
  useRundownScope: () => ({ rundownId: 'rundown' }),
  useReadIsActiveRundownScope: () => () => isActiveScope,
}));
vi.mock('../../../../common/context/EntryActionsContext', () => ({
  useEntryActionsContext: () => ({ applyDelay: vi.fn(), deleteEntry: vi.fn() }),
}));
vi.mock('@dnd-kit/sortable', () => ({
  useSortable: () => ({
    attributes: { tabIndex: 0 },
    listeners: {},
    setNodeRef: () => undefined,
    isDragging: false,
    transform: null,
    transition: undefined,
  }),
}));
vi.mock('../../useEventSelection', () => ({ useEventSelection: () => vi.fn() }));
vi.mock('../DelayInput', () => ({ default: () => null }));

const delay = { id: 'delay-1', type: SupportedEntry.Delay, duration: 60_000 } as OntimeDelay;

let root: Root;
let container: HTMLDivElement;
let RundownDelay: typeof import('../RundownDelay').default;

beforeAll(async () => {
  // test files share modules, a copy another file loaded would not see the mocks above
  vi.resetModules();
  ({ default: RundownDelay } = await import('../RundownDelay'));
});

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function mountWithCursor() {
  await act(async () => root.render(<RundownDelay data={delay} target={null} hasCursor isEditMode onMenu={vi.fn()} />));
  return container.querySelector('[data-testid="rundown-delay"]')?.contains(document.activeElement) ?? false;
}

describe('RundownDelay', () => {
  it('takes the focus with the cursor in the rundown the user works in', async () => {
    isActiveScope = true;
    expect(await mountWithCursor()).toBe(true);
  });

  // the row also mounts when it scrolls into view, which must not pull the keyboard to its rundown
  it('leaves the focus alone in another rundown', async () => {
    isActiveScope = false;
    expect(await mountWithCursor()).toBe(false);
  });
});
