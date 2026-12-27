// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import * as entryActions from '../../../../common/context/EntryActionsContext';
import type { EntryActions } from '../../../../common/hooks/useEntryAction';
import DelayInput from '../DelayInput';

const updateEntry = vi.fn();
let root: Root;
let container: HTMLDivElement;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  updateEntry.mockClear();
  vi.spyOn(entryActions, 'useEntryActionsContext').mockReturnValue({ updateEntry } as unknown as EntryActions);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => root.render(<DelayInput delayId='delay' duration={600_000} />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function type(value: string, key: string) {
  const input = container.querySelector('input')!;
  await act(async () => input.focus());
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => void input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
  return input.value;
}

describe('DelayInput', () => {
  it('saves once on Enter', async () => {
    expect(await type('-5', 'Enter')).toBe('-5m');
    expect(updateEntry).toHaveBeenCalledExactlyOnceWith({ id: 'delay', duration: -300_000 });
  });

  it.each([
    ['Escape', '5'],
    ['Enter', 'later'],
  ])('keeps the delay on %s with "%s"', async (key, value) => {
    expect(await type(value, key)).toBe('+10m');
    expect(updateEntry).not.toHaveBeenCalled();
  });
});
