import { ProjectRundowns, TimerLifeCycle, runtimeStorePlaceholder } from 'ontime-types';

import { makeOntimeEvent } from '../../rundown/__mocks__/rundown.mocks.js';
import { parseTemplateNested } from '../utils/automation.templates.js';
import { isAutomationUsed, isHostname, stringToOSCArgs, toAutomationState } from '../utils/automation.utils.js';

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

describe('isAutomationUsed()', () => {
  it('returns the first event which uses an automation', () => {
    const projectRundowns: ProjectRundowns = {
      'rundown-1': {
        id: 'rundown-1',
        title: 'Rundown 1',
        order: ['1'],
        flatOrder: ['1'],
        entries: {
          '1': makeOntimeEvent({
            id: '1',
            triggers: [
              {
                id: 'trigger-1',
                cycle: TimerLifeCycle.onClock,
                automationId: 'test-automation',
              },
            ],
          }),
        },
        revision: 1,
      },
    };
    const automationId = 'test-automation';

    const result = isAutomationUsed(projectRundowns, automationId);
    expect(result).toStrictEqual(['Rundown 1', '1']);
  });

  it('finds usages in any rundown', () => {
    const projectRundowns: ProjectRundowns = {
      'rundown-1': {
        id: 'rundown-1',
        title: 'Rundown 1',
        order: ['1'],
        flatOrder: ['1'],
        entries: {
          '1': makeOntimeEvent({
            id: '1',
            triggers: [
              {
                id: 'trigger-1',
                cycle: TimerLifeCycle.onClock,
                automationId: 'test-automation',
              },
            ],
          }),
        },
        revision: 1,
      },
      'rundown-2': {
        id: 'rundown-2',
        title: 'Rundown 2',
        order: ['1'],
        flatOrder: ['1'],
        entries: {
          '1': makeOntimeEvent({
            id: '1',
            triggers: [
              {
                id: 'trigger-1',
                cycle: TimerLifeCycle.onClock,
                automationId: 'in-the-second-rundown',
              },
            ],
          }),
        },
        revision: 1,
      },
    };
    const automationId = 'in-the-second-rundown';

    const result = isAutomationUsed(projectRundowns, automationId);
    expect(result).toStrictEqual(['Rundown 2', '1']);
  });

  it('returns returns undefined if there are no matches', () => {
    const projectRundowns: ProjectRundowns = {
      'rundown-1': {
        id: 'rundown-1',
        title: 'Rundown 1',
        order: ['1'],
        flatOrder: ['1'],
        entries: {
          '1': makeOntimeEvent({
            id: '1',
            triggers: [
              {
                id: 'trigger-1',
                cycle: TimerLifeCycle.onClock,
                automationId: 'test-automation',
              },
            ],
          }),
        },
        revision: 1,
      },
    };
    const automationId = 'does-not-exist';

    const result = isAutomationUsed(projectRundowns, automationId);
    expect(result).toBeUndefined();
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
