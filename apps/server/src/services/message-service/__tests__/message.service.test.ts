import { RuntimeStore } from 'ontime-types';

import * as messageService from '../message.service.js';

describe('MessageService', () => {
  let store: Partial<RuntimeStore>;
  beforeEach(() => {
    vi.useFakeTimers();
    store = {};
    messageService.init((key, value) => (store[key] = value));
    messageService.clear();
    // let the publish of the reset end its throttle window
    vi.runAllTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should patch the message state', () => {
    const newState = messageService.patch({
      timer: { text: 'new text', visible: true },
      secondary: 'secondary',
    });

    expect(newState).toMatchObject({
      timer: { text: 'new text', visible: true, blackout: false, blink: false, secondarySource: null, swap: false },
      secondary: 'secondary',
    });
  });

  it('publishes at most once per throttle window, keeping every patch made meanwhile', () => {
    messageService.patch({ timer: { text: 'published' } });
    expect(store.message?.timer.text).toBe('published');

    messageService.patch({ timer: { blink: true } });
    const newState = messageService.patch({ timer: { blackout: true } });
    expect(newState.timer).toMatchObject({ text: 'published', blink: true, blackout: true });
    expect(messageService.getState()).toStrictEqual(newState);
    expect(store.message?.timer.blink).toBe(false);

    vi.runAllTimers();
    expect(store.message).toStrictEqual(newState);
  });

  it('should not affect other properties when patching', () => {
    const newState = messageService.patch({
      timer: { text: 'initial text', visible: true },
    });

    expect(newState).toMatchObject({
      timer: { text: 'initial text', visible: true, blackout: false, blink: false, secondarySource: null, swap: false },
      secondary: '',
    });
  });

  it('releases swap when the secondary leaves the screen, so the next one takes its own spot', () => {
    messageService.patch({ timer: { secondarySource: 'aux1', swap: true } });
    expect(messageService.getState().timer).toMatchObject({ secondarySource: 'aux1', swap: true });

    messageService.patch({ timer: { secondarySource: 'aux2' } });
    expect(messageService.getState().timer.swap).toBe(true);

    messageService.patch({ timer: { secondarySource: null } });
    expect(messageService.getState().timer.swap).toBe(false);
  });

  it('does not hold a swap without a secondary on screen', () => {
    messageService.patch({ timer: { swap: true } });
    messageService.patch({ timer: { secondarySource: 'aux1' } });

    expect(messageService.getState().timer).toMatchObject({ secondarySource: 'aux1', swap: false });
  });
});
