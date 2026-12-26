// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import * as projectRundowns from '../../../common/hooks-query/useProjectRundowns';
import { useSplitRundown } from '../useSplitRundown';

let root: Root;
let split: ReturnType<typeof useSplitRundown>;

function Harness() {
  split = useSplitRundown();
  return null;
}

async function render(search: string) {
  await act(async () =>
    root.render(
      <MemoryRouter key={search} initialEntries={[`/editor?${search}`]}>
        <Harness />
      </MemoryRouter>,
    ),
  );
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.clear();
  // a spy rather than a module mock, client test files share their modules
  vi.spyOn(projectRundowns, 'useProjectRundowns').mockReturnValue({
    data: { loaded: 'loaded', rundowns: [{ id: 'loaded' }, { id: 'day-1' }, { id: 'day-2' }] },
    status: 'success',
  } as unknown as ReturnType<typeof projectRundowns.useProjectRundowns>);
  root = createRoot(document.createElement('div'));
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('shows a split only in Edit, and only for a rundown of the project', async () => {
  await render('layout=planning&split=day-2');
  expect(split.splitRundownId).toBe('day-2');
  await render('layout=control&split=day-2');
  expect(split.splitRundownId).toBeNull();
  expect(split.hasSplit).toBe(true);
  await render('layout=planning&split=deleted');
  expect(split.splitRundownId).toBeNull();
  expect(split.hasSplit).toBe(false);
});

it.each([
  ['the rundown shown there last', 'day-2', 'day-2'],
  ['the first other rundown, when the last one is gone', 'deleted', 'day-1'],
  ['the first other rundown, when the last one is loaded now', 'loaded', 'day-1'],
])('opens with %s', async (_case, lastId, expected) => {
  localStorage.setItem('editor-last-split', lastId);
  await render('layout=planning');
  await act(async () => split.openSplit());
  expect(split.splitRundownId).toBe(expected);
});
