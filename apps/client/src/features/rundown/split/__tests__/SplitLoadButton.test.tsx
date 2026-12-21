// @vitest-environment happy-dom
import { Toolbar } from '@base-ui/react/toolbar';
import { Playback, runtimeStorePlaceholder } from 'ontime-types';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import * as apiUtils from '../../../../common/api/utils';
import * as projectRundowns from '../../../../common/hooks-query/useProjectRundowns';
import { patchRuntimeProperty } from '../../../../common/stores/runtime';
import { useSplitRundown } from '../../../../views/editor/useSplitRundown';
import SplitLoadButton from '../SplitLoadButton';

let root: Root;
let splitRundownId: string | null;
const load = vi.fn();

function Harness() {
  splitRundownId = useSplitRundown().splitRundownId;
  return (
    <Toolbar.Root>
      <SplitLoadButton />
    </Toolbar.Root>
  );
}

const setPlayback = (playback: Playback) =>
  patchRuntimeProperty('timer', { ...runtimeStorePlaceholder.timer, playback });

async function click(label: string) {
  const button = [...document.querySelectorAll('button')].find((element) => element.textContent === label);
  await act(async () => button?.click());
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  load.mockReset().mockResolvedValue(undefined);
  // spies rather than module mocks, client test files share their modules
  vi.spyOn(projectRundowns, 'useProjectRundowns').mockReturnValue({
    data: { loaded: 'day-1', rundowns: [{ id: 'day-1' }, { id: 'day-2' }] },
    status: 'success',
  } as unknown as ReturnType<typeof projectRundowns.useProjectRundowns>);
  vi.spyOn(projectRundowns, 'useMutateProjectRundowns').mockReturnValue({
    load,
  } as unknown as ReturnType<typeof projectRundowns.useMutateProjectRundowns>);

  const container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/editor?layout=planning&split=day-2']}>
        <Harness />
      </MemoryRouter>,
    ),
  );
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  localStorage.clear();
  patchRuntimeProperty('timer', runtimeStorePlaceholder.timer);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('swaps the sides without asking when playback is stopped', async () => {
  setPlayback(Playback.Stop);
  await click('Load');
  expect(load).toHaveBeenCalledExactlyOnceWith('day-2');
  expect(splitRundownId).toBe('day-1');
});

it('asks before stopping playback', async () => {
  setPlayback(Playback.Play);
  await click('Load');
  expect(load).not.toHaveBeenCalled();
  await click('Load rundown');
  expect(load).toHaveBeenCalledExactlyOnceWith('day-2');
  expect(splitRundownId).toBe('day-1');
});

it('keeps the sides and logs when loading fails', async () => {
  const logError = vi.spyOn(apiUtils, 'logAxiosError').mockImplementation(() => undefined);
  load.mockRejectedValue(new Error('failed'));
  await click('Load');
  expect(splitRundownId).toBe('day-2');
  expect(logError).toHaveBeenCalledOnce();
});
