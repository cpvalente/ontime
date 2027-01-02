import { runtimeStorePlaceholder } from 'ontime-types';

const { send } = vi.hoisted(() => ({ send: vi.fn() }));

vi.mock('node:dgram', () => ({
  createSocket: vi.fn(() => ({ send })),
}));

import { parseTemplateNested } from '../automation.templates.js';
import { emitOSC, stringToOSCArgs } from '../clients/osc.client.js';

describe('emitOSC()', () => {
  beforeEach(() => {
    send.mockClear();
  });

  it('resolves templates in the target host before sending', () => {
    emitOSC(
      {
        type: 'osc',
        targetIP: '{{eventNow.custom.oscTarget}}',
        targetPort: 53000,
        address: '/cue/start',
        args: '',
      },
      {
        ...runtimeStorePlaceholder,
        eventNow: {
          id: 'current-event',
          type: 'event',
          cue: '1',
          title: 'Opening',
          note: '',
          timeStart: 0,
          timeEnd: 0,
          duration: 0,
          timerType: 'count-down',
          colour: '',
          delay: 0,
          isPublic: true,
          skip: false,
          endAction: 'none',
          revision: 0,
          custom: { oscTarget: '192.0.2.10' },
        },
      },
    );

    expect(send).toHaveBeenCalledWith(
      expect.anything(),
      0,
      expect.any(Number),
      53000,
      '192.0.2.10',
      expect.any(Function),
    );
  });
});

describe('stringToOSCArgs()', () => {
  it('all types', () => {
    const test = 'test 1111 0.1111 TRUE FALSE';
    const expected = [
      { type: 'string', value: 'test' },
      { type: 'integer', value: 1111 },
      { type: 'float', value: 0.1111 },
      { type: 'true' },
      { type: 'false' },
    ];
    expect(stringToOSCArgs(test)).toStrictEqual(expected);
  });

  it('empty is nothing', () => {
    const test = undefined;
    const expected = undefined;
    expect(stringToOSCArgs(test)).toStrictEqual(expected);
  });

  it('empty is nothing', () => {
    const test = '';
    const expected = undefined;
    expect(stringToOSCArgs(test)).toStrictEqual(expected);
  });

  it('1 space is nothing', () => {
    const test = ' ';
    const expected = undefined;
    expect(stringToOSCArgs(test)).toStrictEqual(expected);
  });

  it('keep other types in strings', () => {
    const test = 'test "1111" "0.1111" "TRUE" "FALSE"';
    const expected = [
      { type: 'string', value: 'test' },
      { type: 'string', value: '1111' },
      { type: 'string', value: '0.1111' },
      { type: 'string', value: 'TRUE' },
      { type: 'string', value: 'FALSE' },
    ];
    expect(stringToOSCArgs(test)).toStrictEqual(expected);
  });

  it('keep spaces in quoted strings', () => {
    const test = '"test space" 1111 0.1111 TRUE FALSE';
    const expected = [
      { type: 'string', value: 'test space' },
      { type: 'integer', value: 1111 },
      { type: 'float', value: 0.1111 },
      { type: 'true' },
      { type: 'false' },
    ];
    expect(stringToOSCArgs(test)).toStrictEqual(expected);
  });

  it('keep spaces escaped quotes', () => {
    const test = '"test \\" space" 1111 0.1111 TRUE FALSE';
    const expected = [
      { type: 'string', value: 'test " space' },
      { type: 'integer', value: 1111 },
      { type: 'float', value: 0.1111 },
      { type: 'true' },
      { type: 'false' },
    ];
    expect(stringToOSCArgs(test)).toStrictEqual(expected);
  });

  it('2 spaces', () => {
    const test = '1111   0.1111 TRUE FALSE';
    const expected = [
      { type: 'integer', value: 1111 },
      { type: 'float', value: 0.1111 },
      { type: 'true' },
      { type: 'false' },
    ];
    expect(stringToOSCArgs(test)).toStrictEqual(expected);
  });
});

describe('parseNestedTemplate() -> stringToOSCArgs()', () => {
  it('specific osc requirements', () => {
    const data = {
      not: {
        so: {
          easy: 'data with space',
          empty: '',
          number: 1234,
          stringNumber: '1234',
        },
      },
    };

    const payloads = [
      {
        test: '"string with space and {{not.so.easy}}"',
        expect: { type: 'string', value: 'string with space and data with space' },
      },
      {
        test: '',
        expect: undefined,
      },
      {
        test: ' ',
        expect: undefined,
      },
      {
        test: '""',
        expect: { type: 'string', value: '' },
      },
      {
        test: '"string with space and {{not.so.empty}}"',
        expect: { type: 'string', value: 'string with space and ' },
      },
      {
        test: '"string with space and {{not.so.number}}"',
        expect: { type: 'string', value: 'string with space and 1234' },
      },
      {
        test: '"string with space and {{not.so.stringNumber}}"',
        expect: { type: 'string', value: 'string with space and 1234' },
      },
      {
        test: '"{{not.so.easy}}" 1',
        expect: [
          { type: 'string', value: 'data with space' },
          { type: 'integer', value: 1 },
        ],
      },
      {
        test: '"{{not.so.empty}}" 1',
        expect: [
          { type: 'string', value: '' },
          { type: 'integer', value: 1 },
        ],
      },
      {
        test: '',
        expect: undefined,
      },
    ];

    payloads.forEach((payload) => {
      const parsedPayload = parseTemplateNested(payload.test, data);
      const parsedArguments = stringToOSCArgs(parsedPayload);
      expect(parsedArguments).toStrictEqual(payload.expect);
    });
  });
});
