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
  expect(submitHandler).toHaveBeenCalledWith('duration', 20 * 60_000);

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
  const render = async (onClear?: () => void) => {
    const root = createRoot(container);
    await act(async () =>
      root.render(
        // its text does not show the milliseconds
        <TimeInput name='duration' time={60_500} onClear={onClear} submitHandler={submitHandler} />,
      ),
    );
    return { root, input: container.querySelector('input')! };
  };

  const passed = await render(vi.fn());
  await act(async () => passed.input.focus());
  await act(async () => passed.input.blur());
  await act(async () => passed.root.unmount());
  expect(submitHandler).not.toHaveBeenCalled();

  const typeAndUnmount = async ({ root, input }: Awaited<ReturnType<typeof render>>) => {
    await act(async () => {
      input.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '20m');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => root.unmount());
  };

  // the field of an aux timer goes away when someone starts it, and a new duration would restart it
  await typeAndUnmount(await render());
  expect(submitHandler).not.toHaveBeenCalled();

  await typeAndUnmount(await render(vi.fn()));
  expect(submitHandler).toHaveBeenCalledExactlyOnceWith('duration', 20 * 60_000);
  container.remove();
});

it.each([
  ['Enter saves a new time', '2m', 'Enter', 120_000],
  ['leaving saves a new time', '2m', null, 120_000],
  ['Escape cancels', '2m', 'Escape', undefined],
  ['Enter on an untouched time changes nothing', null, 'Enter', undefined],
  ['typing the same time changes nothing', '1m', 'Enter', undefined],
  ['text which is not a time is not saved', 'abc', 'Enter', undefined],
  ['a time past the longest is taken as the longest', '90m', 'Enter', 60 * 60_000],
  ['a sign is not a time', '+15m', 'Enter', undefined],
  ['an empty field clears the time', '', 'Enter', 'cleared'],
])('%s', async (_case, typed, key, expected) => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  const changes: unknown[] = [];
  await act(async () =>
    root.render(
      <TimeInput
        name='timeEnd'
        // its text does not show the milliseconds
        time={59_500}
        max={60 * 60_000}
        submitHandler={(_field, value) => changes.push(value)}
        onClear={() => changes.push('cleared')}
      />,
    ),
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
  expect(changes).toStrictEqual(expected === undefined ? [] : [expected]);
  if (expected === undefined) expect(input.value).toBe('00:01:00');

  await act(async () => root.unmount());
  container.remove();
});

it('says so when the text is not a time, until the user leaves', async () => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  await act(async () => root.render(<TimeInput name='timeEnd' time={60_000} submitHandler={vi.fn()} />));

  const input = container.querySelector('input')!;
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'abc');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  expect(document.body.textContent).toContain('Not a time. Stays at 00:01:00');

  await act(async () => input.blur());
  expect(document.body.textContent).not.toContain('Not a time');

  await act(async () => root.unmount());
  container.remove();
});
