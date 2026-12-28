// @vitest-environment happy-dom
import { runtimeStorePlaceholder, SecondarySource, TimerMessage } from 'ontime-types';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setMessage } from '../../../../common/hooks/useSocket';
import { setConnectionEstablished } from '../../../../common/stores/connectionStore';
import { patchRuntimeProperty, runtimeStore } from '../../../../common/stores/runtime';
import { SecondaryInput, TimerMessageInput } from '../MessageControl';

/** the state as published by the server, whichever client changed it */
function publish(timer: Partial<TimerMessage>, secondary = '') {
  act(() => {
    patchRuntimeProperty('message', { timer: { ...runtimeStorePlaceholder.message.timer, ...timer }, secondary });
  });
}

describe('message control', () => {
  let root: Root;
  let container: HTMLDivElement;

  beforeEach(async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    // spy on the shared module rather than mocking it, test files share module state
    vi.spyOn(setMessage, 'timerSecondarySource').mockImplementation((secondarySource: SecondarySource) =>
      publish({ secondarySource }),
    );
    vi.spyOn(setMessage, 'showSecondary').mockReturnValue(true);
    setConnectionEstablished();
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

  const getInput = (label: string) => container.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
  const getSource = () => container.querySelector('[aria-label="Secondary source"]')?.textContent;
  const getButton = () => container.querySelector<HTMLButtonElement>('button[data-testid="toggle secondary"]')!;

  function type(input: HTMLInputElement, value: string) {
    act(() => {
      // React tracks the value property, only the prototype setter reads as a user edit
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it('offers the source which was last on screen, whoever put it there', async () => {
    publish({ secondarySource: 'aux1' });
    await act(async () => root.render(<SecondaryInput />));

    act(() => getButton().click());
    expect(getSource()).toContain('Aux 1');

    publish({ secondarySource: 'aux2' });
    expect(getSource()).toContain('Aux 2');
    expect(getButton().title).toBe('Toggle secondary visibility');

    publish({ secondarySource: null });
    expect(getSource()).toContain('Aux 2');

    act(() => getButton().click());
    expect(setMessage.showSecondary).toHaveBeenCalledExactlyOnceWith('aux2', '');
  });

  it('keeps a prepared text without holding back the live source', async () => {
    await act(async () => root.render(<SecondaryInput />));
    type(getInput('Secondary message'), 'Prepared');

    publish({ secondarySource: 'aux2' });
    expect(getSource()).toContain('Aux 2');
    expect(getButton().title).toBe('Toggle secondary visibility');

    publish({ secondarySource: 'secondary' }, 'Live');
    expect(getInput('Secondary message').value).toBe('Prepared');
    expect(getButton().title).toBe('Apply secondary');
  });

  it('follows the live text again once it matches the edit', async () => {
    publish({ text: 'One', visible: true });
    await act(async () => root.render(<TimerMessageInput />));
    type(getInput('Timer message'), 'Two');

    publish({ text: 'Two', visible: true });
    publish({ text: 'Three', visible: true });
    expect(getInput('Timer message').value).toBe('Three');
  });
});
