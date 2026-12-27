import { act, useRef } from 'react';
import { createRoot } from 'react-dom/client';

import useReactiveTextInput from '../useReactiveTextInput';

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true));
afterEach(() => vi.unstubAllGlobals());

function Field({ onSubmit }: { onSubmit: (value: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return <input ref={ref} {...useReactiveTextInput('before', onSubmit, ref, { submitOnEnter: true })} />;
}

it.each([
  ['saves text which was typed', undefined, ['typed']],
  ['saves once after Enter', 'Enter', ['typed']],
  ['saves nothing after Escape', 'Escape', []],
])('%s when its field goes away', async (_case, key, expected) => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const onSubmit = vi.fn();
  await act(async () => root.render(<Field onSubmit={onSubmit} />));

  const input = container.querySelector('input')!;
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'typed');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  if (key) await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })));
  await act(async () => root.unmount());

  expect(onSubmit.mock.calls.flat()).toStrictEqual(expected);
  container.remove();
});
