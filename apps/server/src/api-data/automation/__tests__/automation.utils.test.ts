import { TimerLifeCycle, runtimeStorePlaceholder } from 'ontime-types';

import { makeOntimeEvent, makeRundown } from '../../rundown/__mocks__/rundown.mocks.js';
import { parseTemplateNested } from '../utils/automation.templates.js';
import { collectRundownUsage, isHostname, stringToOSCArgs, toAutomationState } from '../utils/automation.utils.js';

describe('isHostname()', () => {
  it.each(['localhost', 'qlab', 'osc.example.com', 'osc-target.example'])('accepts %s', (hostname) => {
    expect(isHostname(hostname)).toBe(true);
  });

  it.each(['not a host', '-osc.example', 'osc-.example', 'osc..example', 'osc.example.'])('rejects %s', (hostname) => {
    expect(isHostname(hostname)).toBe(false);
  });
});

describe('test stringToOSCArgs()', () => {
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

describe('collectRundownUsage()', () => {
  it('lists each event once, however many lifecycles it starts the automation on', () => {
    const trigger = (cycle: TimerLifeCycle, automationId: string) => ({ id: cycle, cycle, automationId });
    const rundown = makeRundown({
      title: 'Morning',
      entries: {
        a: makeOntimeEvent({
          id: 'a',
          triggers: [trigger(TimerLifeCycle.onStart, 'lights'), trigger(TimerLifeCycle.onFinish, 'lights')],
        }),
        b: makeOntimeEvent({
          id: 'b',
          triggers: [trigger(TimerLifeCycle.onLoad, 'lights'), trigger(TimerLifeCycle.onLoad, 'sound')],
        }),
      },
    });

    expect(collectRundownUsage(rundown)).toStrictEqual({
      title: 'Morning',
      automations: new Map([
        ['lights', ['a', 'b']],
        ['sound', ['b']],
      ]),
    });
  });
});

describe('toAutomationState()', () => {
  const state = toAutomationState({
    ...runtimeStorePlaceholder,
    offset: { ...runtimeStorePlaceholder.offset, absolute: 40, relative: 10, expectedRundownEnd: 500 },
  });

  test('offers the offset since the last reset as offset.current', () => {
    expect(parseTemplateNested('{{offset.current}} {{offset.expectedRundownEnd}}', state)).toBe('10 500');
  });

  test('does not offer offset.absolute or offset.relative', () => {
    expect(parseTemplateNested('{{offset.absolute}} {{offset.relative}}', state)).toBe(
      '{{offset.absolute}} {{offset.relative}}',
    );
  });
});
