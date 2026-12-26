import { validateMessage, validateTimerMessage } from '../message.utils.js';

describe('validateMessage()', () => {
  it('returns a valid Message object', () => {
    expect(validateMessage('test')).toEqual('test');
  });
  it('decodes encoded text, and keeps text which is not encoded', () => {
    expect(validateMessage('5%20minutes')).toBe('5 minutes');
    expect(validateMessage('50% left')).toBe('50% left');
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
});
