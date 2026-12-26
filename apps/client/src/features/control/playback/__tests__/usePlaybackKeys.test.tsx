// @vitest-environment happy-dom
import { Playback, runtimeStorePlaceholder } from 'ontime-types';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { setPlayback } from '../../../../common/hooks/useSocket';
import { patchRuntime, runtimeStore } from '../../../../common/stores/runtime';
import { usePlaybackKeys } from '../usePlaybackKeys';

function Keys({ isEnabled, hasMenu }: { isEnabled: boolean; hasMenu?: boolean }) {
  usePlaybackKeys(isEnabled);
  return (
    <>
      <button />
      <input />
      {hasMenu && <div role='menu' />}
    </>
  );
}

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  for (const action of ['startNext', 'next', 'stop'] as const) {
    vi.spyOn(setPlayback, action).mockImplementation(() => {});
  }
  patchRuntime({
    timer: { ...runtimeStorePlaceholder.timer, playback: Playback.Play },
    rundown: { ...runtimeStorePlaceholder.rundown, numEvents: 3, selectedEventIndex: 0 },
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  runtimeStore.setState({ ...runtimeStorePlaceholder });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function press(code: string, target: Element = document.body, init: KeyboardEventInit = {}) {
  const key = code === 'Space' ? ' ' : code.replace('Key', '').toLowerCase();
  target.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, ...init }));
}

it('starts the next event with Space, loads it with N, and never stops with Escape', async () => {
  await act(async () => root.render(<Keys isEnabled />));

  press('Space');
  press('Space', document.body, { repeat: true });
  press('KeyN');
  press('Escape');

  expect(setPlayback.startNext).toHaveBeenCalledOnce();
  expect(setPlayback.next).toHaveBeenCalledOnce();
  expect(setPlayback.stop).not.toHaveBeenCalled();
});

it('leaves the keys to buttons, fields and open menus', async () => {
  await act(async () => root.render(<Keys isEnabled />));
  press('Space', container.querySelector('button')!);
  press('Space', container.querySelector('input')!);
  press('KeyN', container.querySelector('input')!);

  await act(async () => root.render(<Keys isEnabled hasMenu />));
  press('Space');
  press('KeyN');

  await act(async () => root.render(<Keys isEnabled={false} />));
  press('Space');
  press('KeyN');

  expect(setPlayback.startNext).not.toHaveBeenCalled();
  expect(setPlayback.next).not.toHaveBeenCalled();
});

it('releases a button after a pointer click, not after a click from the keyboard', async () => {
  await act(async () => root.render(<Keys isEnabled />));
  const button = container.querySelector('button')!;

  button.focus();
  button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
  expect(document.activeElement).toBe(button);

  button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  expect(document.activeElement).not.toBe(button);
});
