// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import Finder from './Finder';
import * as finder from './useFinder';

const results = ['first', 'second', 'third'].map((id, index) => ({
  id,
  eventIndex: index + 1,
  title: id,
  cue: '',
  colour: '',
  match: null,
}));

let root: Root;
let container: HTMLDivElement;

const getRows = () => [...document.querySelectorAll<HTMLElement>('[data-testid="finder-result"]')];
const getHighlighted = () => getRows().findIndex((row) => row.dataset.selected === 'true');

describe('Finder', () => {
  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.spyOn(finder, 'default').mockReturnValue({
      select: vi.fn(),
      results,
      error: null,
      total: results.length,
      filters: [],
      appliedFilter: null,
    });
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    await act(async () => root.render(<Finder isOpen onClose={vi.fn()} />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('highlights the result the pointer moves over', async () => {
    await act(async () => getRows()[1].dispatchEvent(new PointerEvent('pointermove', { bubbles: true })));

    expect(getHighlighted()).toBe(1);
  });

  it('keeps the highlight when the list scrolls under a pointer at rest', async () => {
    // browsers send this without a move, when another row ends up under the pointer
    await act(async () => getRows()[2].dispatchEvent(new PointerEvent('pointerover', { bubbles: true })));

    expect(getHighlighted()).toBe(0);
  });
});
