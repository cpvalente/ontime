import { Automation, ProjectRundowns, TimerLifeCycle, runtimeStorePlaceholder } from 'ontime-types';

import { makeOntimeEvent } from '../../rundown/__mocks__/rundown.mocks.js';
import {
  buildTriggerIndex,
  findMissingReference,
  isAutomationUsed,
  isHostname,
  parseTemplateNested,
  resolveFilter,
  resolveOutputs,
  stringToOSCArgs,
  toAutomationState,
} from '../automation.utils.js';
import { makeHTTPAction } from './testUtils.js';

function makeAutomation(automation: Partial<Automation> & Pick<Automation, 'id'>): Automation {
  return {
    title: automation.id,
    triggers: [],
    filter: { type: 'local', filter: { rule: 'all', conditions: [] } },
    action: { type: 'local', outputs: [] },
    ...automation,
  };
}

describe('isHostname()', () => {
  it.each(['localhost', 'qlab', 'osc.example.com', 'osc-target.example'])('accepts %s', (hostname) => {
    expect(isHostname(hostname)).toBe(true);
  });

  it.each(['not a host', '-osc.example', 'osc-.example', 'osc..example', 'osc.example.'])('rejects %s', (hostname) => {
    expect(isHostname(hostname)).toBe(false);
  });
});

describe('parseTemplateNested()', () => {
  it('parses string with a single-level variable name', () => {
    const store = { timer: 10 };
    const templateString = '/test/{{timer}}';
    const result = parseTemplateNested(templateString, store);
    expect(result).toEqual('/test/10');
  });

  it('parses string with a nested variable name', () => {
    const store = { timer: { clock: 10 } };
    const templateString = '/timer/{{timer.clock}}';
    const result = parseTemplateNested(templateString, store);
    expect(result).toEqual('/timer/10');
  });

  it('parses string with multiple variables', () => {
    const mockState = { test1: 'that', test2: 'this' };
    const testString = '{{test1}} should replace {{test2}}';
    const expected = `${mockState.test1} should replace ${mockState.test2}`;

    const result = parseTemplateNested(testString, mockState);
    expect(result).toStrictEqual(expected);
  });

  it('correctly parses a string without templates', () => {
    const testString = 'That should replace {test}';

    const result = parseTemplateNested(testString, {});
    expect(result).toStrictEqual(testString);
  });

  it('handles scenarios with missing variables', () => {
    // by failing to provide a value, we give visibility to
    // potential issues in the given string
    const mockState = { test1: 'that', test2: 'this' };
    const testString = '{{test1}} should replace {{test2}}, but not {{test3}}';
    const expected = `${mockState.test1} should replace ${mockState.test2}, but not {{test3}}`;

    const result = parseTemplateNested(testString, mockState);
    expect(result).toStrictEqual(expected);
  });
});

describe('parseNestedTemplate() -> resolveAliasData()', () => {
  it('resolves data through callback', () => {
    const data = {
      not: {
        so: {
          easy: '3',
        },
      },
    };
    const aliases = {
      easy: { key: 'not.so.easy', cb: (value: string) => `testing-${value}` },
    };

    const easyParse = parseTemplateNested('{{human.easy}}', data, aliases);
    expect(easyParse).toBe('testing-3');
  });
  it('handles a mixed operation', () => {
    const data = {
      not: {
        so: {
          easy: '3',
        },
      },
      other: {
        value: 42,
      },
    };
    const aliases = {
      easy: { key: 'not.so.easy', cb: (value: string) => `testing-${value}` },
    };

    const easyParse = parseTemplateNested('{{other.value}} to {{human.easy}}', data, aliases);
    expect(easyParse).toBe('42 to testing-3');
  });
  it('returns given key when not found', () => {
    const data = {
      not: {
        so: {
          easy: '3',
        },
      },
      other: {
        value: 5,
      },
    };
    const aliases = {
      easy: { key: 'not.so.easy', cb: (value: string) => `testing-${value}` },
    };

    const easyParse = parseTemplateNested('{{other.value}} to {{human.easy}} {{human.not.found}}', data, aliases);
    expect(easyParse).toBe('5 to testing-3 {{human.not.found}}');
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

describe('buildTriggerIndex()', () => {
  it('lists the automations of each lifecycle', () => {
    const index = buildTriggerIndex({
      a: makeAutomation({ id: 'a', triggers: [{ cycle: TimerLifeCycle.onStart, skipOnResume: true }] }),
      b: makeAutomation({
        id: 'b',
        triggers: [{ cycle: TimerLifeCycle.onStart, skipOnResume: false }, { cycle: TimerLifeCycle.onLoad }],
      }),
      c: makeAutomation({ id: 'c' }),
    });

    expect(index.get(TimerLifeCycle.onStart)).toStrictEqual([
      { automationId: 'a', skipOnResume: true },
      { automationId: 'b', skipOnResume: false },
    ]);
    expect(index.get(TimerLifeCycle.onLoad)).toStrictEqual([{ automationId: 'b', skipOnResume: false }]);
    expect(index.get(TimerLifeCycle.onStop)).toBeUndefined();
  });
});

describe('resolveFilter() and resolveOutputs()', () => {
  const sharedFilter = { id: 'f', title: 'Shared', rule: 'any' as const, conditions: [] };
  const sharedAction = { id: 'x', title: 'Shared', outputs: [makeHTTPAction()] };

  it('returns an automation its own filter and outputs', () => {
    const filter = { rule: 'all' as const, conditions: [] };
    expect(resolveFilter({ type: 'local', filter }, {})).toBe(filter);
    expect(resolveOutputs({ type: 'local', outputs: [] }, {})).toStrictEqual([]);
  });

  it('returns the shared filter and action an automation uses, undefined when they are gone', () => {
    expect(resolveFilter({ type: 'shared', filterId: 'f' }, { f: sharedFilter })).toBe(sharedFilter);
    expect(resolveFilter({ type: 'shared', filterId: 'gone' }, { f: sharedFilter })).toBeUndefined();
    expect(resolveOutputs({ type: 'shared', actionId: 'x' }, { x: sharedAction })).toBe(sharedAction.outputs);
    expect(resolveOutputs({ type: 'shared', actionId: 'gone' }, { x: sharedAction })).toBeUndefined();
  });
});

describe('findMissingReference()', () => {
  it('finds the first shared filter or action which does not exist', () => {
    const automations = [
      makeAutomation({ id: 'ok', filter: { type: 'shared', filterId: 'f' } }),
      makeAutomation({ id: 'broken', action: { type: 'shared', actionId: 'gone' } }),
    ];
    const settings = { filters: { f: { id: 'f', title: 'f', rule: 'all' as const, conditions: [] } }, actions: {} };

    expect(findMissingReference(automations, settings)).toStrictEqual({
      automationTitle: 'broken',
      kind: 'action',
      id: 'gone',
    });
    expect(findMissingReference(automations.slice(0, 1), settings)).toBeUndefined();
  });
});
