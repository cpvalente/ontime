import { validateMessage, validateTimerMessage } from '../message.utils.js';

describe('validateMessage()', () => {
  it('returns a valid Message object', () => {
    expect(validateMessage('test')).toEqual('test');
  });
});

describe('validateTimerMessage()', () => {
  it('returns a valid Timer Message object', () => {
    const payload = {
      text: '12312',
      visible: 'true',
      blink: 'true',
      blackout: 'true',
    };
    const expected = {
      text: '12312',
      visible: true,
      blink: true,
      blackout: true,
    };

    expect(validateTimerMessage(payload)).toEqual(expected);
  });
  it('skips keys not given', () => {
    const payload = {
      visible: 'true',
    };
    const expected = {
      visible: true,
    };

    expect(validateTimerMessage(payload)).toStrictEqual(expected);
  });
  it('accepts the event as secondary source', () => {
    expect(validateTimerMessage({ secondarySource: 'event' })).toStrictEqual({ secondarySource: 'event' });
  });
  it('clears a secondary source it does not know', () => {
    expect(validateTimerMessage({ secondarySource: 'nope' })).toStrictEqual({ secondarySource: null });
  });
});
