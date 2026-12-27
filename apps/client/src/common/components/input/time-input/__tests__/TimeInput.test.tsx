import { act, useEffect, useRef } from 'react';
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

it('selects its time when it is focused as it appears', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);

  // as a row of the rundown does, when a click on a time turns it into a field
  function Row() {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => ref.current?.querySelector('input')?.focus(), []);
    return (
      <div ref={ref}>
        <TimeInput name='duration' time={60_000} submitHandler={vi.fn()} />
      </div>
    );
  }
  await act(async () => root.render(<Row />));

  const input = container.querySelector('input')!;
  expect([input.selectionStart, input.selectionEnd]).toStrictEqual([0, '00:01:00'.length]);

  await act(async () => root.unmount());
  container.remove();
});

it('stays selected when its time changes before the user types', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const render = (time: number) =>
    act(async () => root.render(<TimeInput name='timeEnd' time={time} submitHandler={vi.fn()} />));

  await render(0);
  const input = container.querySelector('input')!;
  await act(async () => input.focus());
  await render(60_000);
  expect(input.value).toBe('00:01:00');
  expect([input.selectionStart, input.selectionEnd]).toStrictEqual([0, '00:01:00'.length]);

  await act(async () => root.unmount());
  container.remove();
});

it('saves what was typed when it goes away, and leaves a time which was not typed', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  const submitHandler = vi.fn();
  const render = async () => {
    const root = createRoot(container);
    // its text does not show the milliseconds
    await act(async () => root.render(<TimeInput name='duration' time={60_500} submitHandler={submitHandler} />));
    return { root, input: container.querySelector('input')! };
  };

  const passed = await render();
  await act(async () => passed.input.focus());
  await act(async () => passed.input.blur());
  await act(async () => passed.root.unmount());
  expect(submitHandler).not.toHaveBeenCalled();

  const typed = await render();
  await act(async () => {
    typed.input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(typed.input, '20m');
    typed.input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => typed.root.unmount());
  expect(submitHandler).toHaveBeenCalledExactlyOnceWith('duration', '20m');
  container.remove();
});

it.each([
  ['Enter locks a time which is not locked, even unchanged', false, null, 'Enter', ['00:01:00']],
  ['Enter leaves a locked time which did not change', true, null, 'Enter', []],
  ['leaving a time which is not locked does not lock it', false, null, null, []],
  ['typing the time it has locks it', false, '1m', null, ['1m']],
  ['clearing a time releases its lock', true, '', 'Enter', ['']],
  ['a time without a lock ignores an empty value', undefined, '', 'Enter', []],
])('%s', async (_case, isLocked, typed, key, expected) => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const submitHandler = vi.fn();
  await act(async () =>
    root.render(<TimeInput name='timeEnd' time={60_000} isLocked={isLocked} submitHandler={submitHandler} />),
  );

  const input = container.querySelector('input')!;
  await act(async () => {
    input.focus();
    if (typed === null) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, typed);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    if (key) input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    else input.blur();
  });
  expect(submitHandler.mock.calls.map(([, value]) => value)).toStrictEqual(expected);

  await act(async () => root.unmount());
  container.remove();
});
