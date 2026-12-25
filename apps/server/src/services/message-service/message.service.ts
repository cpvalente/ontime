import { MessageState, runtimeStorePlaceholder } from 'ontime-types';
import { withoutUndefinedValues } from 'ontime-utils';
import { DeepPartial } from 'ts-essentials';

import type { PublishFn } from '../../stores/EventStore.js';
import { throttle } from '../../utils/throttle.js';

/**
 * The service owns the message state, only publishing it is throttled
 * so patches made within one throttle window build on each other
 */
let state: MessageState = { ...runtimeStorePlaceholder.message };
let throttledSet: PublishFn = () => undefined;

/**
 * Provides the store publisher
 */
export function init(storeSetter: PublishFn) {
  throttledSet = throttle(storeSetter, 100);
  state = { ...runtimeStorePlaceholder.message };
}

/**
 * Exposes function to reset the internal state
 */
export function clear() {
  state = { ...runtimeStorePlaceholder.message };
  throttledSet('message', state);
}

/**
 * Exposes the internal state of the message service
 */
export function getState(): MessageState {
  return state;
}

/**
 * Utility function allows patching internal object
 */
export function patch(patch: DeepPartial<MessageState>): MessageState {
  const newState = { ...state };

  if (patch.timer !== undefined) {
    const sanitisedTimer = withoutUndefinedValues(patch.timer);
    newState.timer = { ...newState.timer, ...sanitisedTimer };
  }
  if ('secondary' in patch && patch.secondary !== undefined) newState.secondary = patch.secondary;

  // a swap left behind would put the next secondary in the main spot without anyone asking for it
  if (newState.timer.secondarySource === null && newState.timer.swap) {
    newState.timer = { ...newState.timer, swap: false };
  }

  state = newState;
  throttledSet('message', newState);
  return newState;
}
