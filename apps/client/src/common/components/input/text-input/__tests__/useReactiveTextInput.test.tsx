// @vitest-environment happy-dom
import { act, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import useReactiveTextInput from '../useReactiveTextInput';

const submit = vi.fn();
let container: HTMLDivElement;
let root: Root;

function Field({ text }: { text: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return <input ref={ref} {...useReactiveTextInput(text, submit, ref, { submitOnEnter: true })} />;
}

const render = (text: string) => act(async () => root.render(<Field text={text} />));
const getInput = () => container.querySelector('input')!;

const type = (value: string) =>
  act(async () => {
    getInput().focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(getInput(), value);
    getInput().dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  submit.mockClear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await render('Opening');
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

it('keeps what the user is typing when a new text comes from the server', async () => {
  await type('Interval');
  await render('Closing');
  expect(getInput().value).toBe('Interval');

  await act(async () => getInput().blur());
  expect(submit).toHaveBeenCalledExactlyOnceWith('Interval');
});
