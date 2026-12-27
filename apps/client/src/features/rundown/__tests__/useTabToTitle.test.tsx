// @vitest-environment happy-dom
import { act, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import * as rundownScope from '../../../common/context/RundownScopeContext';
import { useTabToTitle } from '../common/useTabToTitle';

function Row({ isEditing }: { isEditing: boolean }) {
  const ref = useRef<HTMLDivElement | null>(null);
  useTabToTitle(ref, isEditing);
  return (
    <div ref={ref}>
      <span data-field='title'>{isEditing && <input id='title' />}</span>
      <span data-field='duration'>{isEditing && <input id='duration' />}</span>
    </div>
  );
}

let root: Root;
let container: HTMLDivElement;

async function render(isEditing: boolean) {
  await act(async () =>
    root.render(
      <>
        <button id='select' />
        <textarea id='note' />
        <Row isEditing={isEditing} />
      </>,
    ),
  );
}

const get = (id: string) => document.getElementById(id) as HTMLElement;

/** @returns whether the browser is left to move the focus */
function pressTab(options?: KeyboardEventInit) {
  const target = document.activeElement ?? document.body;
  const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, ...options });
  return target.dispatchEvent(event);
}

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(rundownScope, 'useReadIsActiveRundownScope').mockReturnValue(() => true);
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await render(false);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('useTabToTitle', () => {
  it('goes to the title once for each selection', async () => {
    await render(true);
    expect(pressTab()).toBe(false);
    expect(document.activeElement).toBe(get('title'));

    get('title').blur();
    expect(pressTab()).toBe(true);

    await render(false);
    await render(true);
    expect(pressTab()).toBe(false);
  });

  it('starts from the button which selected the entry', async () => {
    get('select').focus();
    await render(true);
    pressTab();
    expect(document.activeElement).toBe(get('title'));
  });

  it('leaves Tab alone once the focus is elsewhere', async () => {
    await render(true);
    get('note').focus();
    expect(pressTab()).toBe(true);
    get('duration').focus();
    expect(pressTab()).toBe(true);
  });

  it('leaves Tab alone when the selection changes while typing', async () => {
    get('note').focus();
    await render(true);
    expect(pressTab()).toBe(true);
  });

  it('leaves Shift + Tab and other rundowns alone', async () => {
    await render(true);
    expect(pressTab({ shiftKey: true })).toBe(true);

    vi.spyOn(rundownScope, 'useReadIsActiveRundownScope').mockReturnValue(() => false);
    await render(true);
    expect(pressTab()).toBe(true);
  });
});
