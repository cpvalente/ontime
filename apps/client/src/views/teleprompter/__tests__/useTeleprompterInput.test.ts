// @vitest-environment happy-dom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useTeleprompterInput } from '../useTeleprompterInput';

describe('useTeleprompterInput()', () => {
  let root: Root;
  const view = document.createElement('div');
  const screen = document.createElement('div');
  const scroller = document.createElement('div');
  scroller.className = 'teleprompter__scroller';
  screen.setPointerCapture = vi.fn();
  screen.append(scroller);
  view.append(screen);
  const onCommand = vi.fn();
  const control = { by: vi.fn(), end: vi.fn() };

  function Host() {
    useTeleprompterInput({ screen, onCommand, control, rowHeight: 10 });
    return null;
  }

  // happy-dom leaves out the position and the kind of pointer of a pointer event
  const pointer = (type: string, clientY: number, pointerType = 'touch') => {
    const event = new PointerEvent(type, { bubbles: true });
    Object.defineProperties(event, {
      clientY: { value: clientY },
      pointerType: { value: pointerType },
      pointerId: { value: 1 },
      isPrimary: { value: true },
    });
    scroller.dispatchEvent(event);
  };
  const spin = (deltaY: number) => screen.dispatchEvent(new WheelEvent('wheel', { deltaY, deltaMode: 1 }));

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.useFakeTimers();
    onCommand.mockClear();
    control.by.mockClear();
    control.end.mockClear();
    view.className = 'teleprompter';
    root = createRoot(document.createElement('div'));
    await act(async () => root.render(createElement(Host)));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('gives the user control of the rows while the wheel turns, and lets go once it rests', () => {
    spin(1);
    vi.advanceTimersByTime(100);
    spin(2);
    expect(control.by).toHaveBeenCalledTimes(2);
    expect(control.end).not.toHaveBeenCalled();

    vi.advanceTimersByTime(200);
    expect(control.end).toHaveBeenCalledTimes(1);
    expect(onCommand.mock.calls.map(([command]) => command)).toEqual([
      { type: 'scroll', lines: 1 },
      { type: 'scroll', lines: 2 },
    ]);
  });

  it('leaves a pinch on a trackpad to zoom the page', () => {
    const pinch = new WheelEvent('wheel', { deltaY: 1, deltaMode: 1 });
    // happy-dom leaves out the modifier keys of a wheel event
    Object.defineProperty(pinch, 'ctrlKey', { value: true });
    screen.dispatchEvent(pinch);
    expect(control.by).not.toHaveBeenCalled();
    expect(onCommand).not.toHaveBeenCalled();
  });

  it('gives the user control of the rows while a finger drags them, and lets go when it lifts', () => {
    pointer('pointerdown', 100);
    pointer('pointermove', 80);
    expect(control.by).toHaveBeenCalledWith(2);
    expect(onCommand).toHaveBeenCalledWith({ type: 'scroll', lines: 2 });
    expect(control.end).not.toHaveBeenCalled();

    pointer('pointerup', 80);
    expect(control.end).toHaveBeenCalledTimes(1);
  });

  it('moves the rows with the finger on a screen mirrored vertically', () => {
    view.classList.add('teleprompter--flip-v');
    pointer('pointerdown', 100);
    pointer('pointermove', 80);
    expect(control.by).toHaveBeenCalledWith(-2);
  });

  it('leaves a mouse to its wheel, so a click never drags the rows', () => {
    pointer('pointerdown', 100, 'mouse');
    pointer('pointermove', 80, 'mouse');
    expect(control.by).not.toHaveBeenCalled();
    expect(onCommand).not.toHaveBeenCalled();
  });

  it('sends the first move straight away, and groups the moves after it into one scroll per interval', () => {
    spin(1);
    spin(2);
    spin(3);
    expect(onCommand.mock.calls.map(([command]) => command)).toEqual([{ type: 'scroll', lines: 1 }]);

    vi.advanceTimersByTime(100);
    expect(onCommand.mock.calls.map(([command]) => command)).toEqual([
      { type: 'scroll', lines: 1 },
      { type: 'scroll', lines: 5 },
    ]);
  });

  it('sends the moves still waiting when the finger lifts, rather than at the end of the interval', () => {
    pointer('pointerdown', 100);
    pointer('pointermove', 90);
    pointer('pointermove', 80);
    pointer('pointermove', 70);
    expect(onCommand).toHaveBeenCalledTimes(1);

    pointer('pointerup', 70);
    expect(onCommand.mock.calls.map(([command]) => command)).toEqual([
      { type: 'scroll', lines: 1 },
      { type: 'scroll', lines: 2 },
    ]);
    expect(control.end).toHaveBeenCalledTimes(1);
  });
});
