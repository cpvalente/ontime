import { act } from 'react';
import { createRoot } from 'react-dom/client';

import TimeInput from '../TimeInput';

beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true));
afterEach(() => vi.unstubAllGlobals());

it('keeps what the user is typing when a new time comes from the server', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const submitHandler = vi.fn();
  const render = (time: number) =>
    act(async () => root.render(<TimeInput name='duration' time={time} submitHandler={submitHandler} />));

  await render(0);
  const input = container.querySelector('input')!;
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '20m');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  await render(60_000);
  expect(input.value).toBe('20m');

  await act(async () => input.blur());
  expect(submitHandler).toHaveBeenCalledWith('duration', '20m');

  await render(20 * 60_000);
  expect(input.value).toBe('00:20:00');

  await act(async () => root.unmount());
  container.remove();
});
