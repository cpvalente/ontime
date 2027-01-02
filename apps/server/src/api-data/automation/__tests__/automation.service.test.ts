import {
  AutomationDTO,
  AutomationSettings,
  PlayableEvent,
  ProjectRundowns,
  RuntimeStore,
  TimerLifeCycle,
} from 'ontime-types';
import { testConditions } from 'ontime-utils';

import { makeRuntimeStoreData } from '../../../stores/__mocks__/runtimeStore.mocks.js';
import { eventStore } from '../../../stores/EventStore.js';
import { RuntimeState } from '../../../stores/runtimeState.js';
import * as logger from '../../logs/logs.service.js';
import { makeOntimeEvent, makeRundown } from '../../rundown/__mocks__/rundown.mocks.js';
import * as rundownService from '../../rundown/rundown.service.js';
import { addAutomation } from '../automation.dao.js';
import { AutomationUsedByEventError } from '../automation.errors.js';
import {
  deleteAutomation,
  deleteAutomationTriggers,
  getAllAutomationEventUsage,
  initAutomations,
  shutdownAutomations,
  testOutput,
  triggerAutomations,
} from '../automation.service.js';
import * as httpClient from '../clients/http.client.js';
import * as oscClient from '../clients/osc.client.js';
import { makeHTTPAction, makeOSCAction } from './testUtils.js';

const environment = vi.hoisted(() => ({ isOntimeCloud: false }));
vi.mock('../../../setup/environment.js', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  get isOntimeCloud() {
    return environment.isOntimeCloud;
  },
}));

const project = vi.hoisted(() => ({
  automation: { enabledAutomations: true, enabledOscIn: true, oscPortIn: 8888, automations: {} } as AutomationSettings,
  rundowns: {} as ProjectRundowns,
}));

vi.mock('../../logs/logs.service.js', () => ({ info: vi.fn(), warning: vi.fn(), error: vi.fn() }));

vi.mock('../../../classes/data-provider/DataProvider.js', () => {
  return {
    getDataProvider: vi.fn().mockImplementation(() => {
      return {
        getAutomation: () => project.automation,
        setAutomation: (newData: AutomationSettings) => (project.automation = newData),
        getProjectRundowns: () => project.rundowns,
      };
    }),
  };
});

afterAll(() => {
  shutdownAutomations();
  vi.clearAllMocks();
});

function makeAutomation(automation: Partial<AutomationDTO> = {}): AutomationDTO {
  return {
    title: 'test',
    triggers: [],
    filter: { rule: 'all', conditions: [] },
    outputs: [makeHTTPAction()],
    ...automation,
  };
}

describe('triggerAction()', () => {
  let oscSpy = vi.spyOn(oscClient, 'emitOSC');
  let httpSpy = vi.spyOn(httpClient, 'emitHTTP');

  beforeAll(() => {
    initAutomations();
    eventStore.init(makeRuntimeStoreData());
  });

  beforeEach(async () => {
    oscSpy = vi.spyOn(oscClient, 'emitOSC').mockImplementation(() => {});
    httpSpy = vi.spyOn(httpClient, 'emitHTTP').mockImplementation(() => {});

    project.automation.automations = {};
    await addAutomation(
      makeAutomation({
        title: 'test-osc',
        triggers: [TimerLifeCycle.onLoad],
        outputs: [makeOSCAction()],
      }),
    );
    await addAutomation(makeAutomation({ title: 'test-http', triggers: [TimerLifeCycle.onFinish] }));
  });

  it('should trigger automations for a given action', () => {
    triggerAutomations(TimerLifeCycle.onLoad);
    expect(oscSpy).toHaveBeenCalledTimes(1);
    expect(httpSpy).not.toBeCalled();
    oscSpy.mockReset();
    httpSpy.mockReset();

    triggerAutomations(TimerLifeCycle.onStart);
    expect(oscClient.emitOSC).not.toBeCalled();
    expect(httpSpy).not.toBeCalled();
    oscSpy.mockReset();
    httpSpy.mockReset();

    triggerAutomations(TimerLifeCycle.onFinish);
    expect(oscSpy).not.toBeCalled();
    expect(httpSpy).toHaveBeenCalledTimes(1);
    oscSpy.mockReset();
    httpSpy.mockReset();

    triggerAutomations(TimerLifeCycle.onStop);
    expect(oscSpy).not.toBeCalled();
    expect(httpSpy).not.toBeCalled();
  });

  it('runs an automation the loaded event triggers, once even when it also has the trigger', async () => {
    const { id } = await addAutomation(makeAutomation({ title: 'from-event', triggers: [TimerLifeCycle.onStart] }));
    const eventNow = makeOntimeEvent({
      triggers: [{ id: 'trigger', cycle: TimerLifeCycle.onStart, automationId: id }],
    });

    triggerAutomations(TimerLifeCycle.onStart, { eventNow });

    expect(httpSpy).toHaveBeenCalledTimes(1);
  });

  it('never sends OSC in Ontime Cloud', () => {
    environment.isOntimeCloud = true;
    onTestFinished(() => {
      environment.isOntimeCloud = false;
    });

    triggerAutomations(TimerLifeCycle.onLoad);
    testOutput(makeOSCAction());

    expect(oscSpy).not.toBeCalled();
  });

  it('filters runtime keys on the carried state and other keys on the store', async () => {
    eventStore.init(
      makeRuntimeStoreData({
        eventNow: makeOntimeEvent({ id: 'next' }),
        message: { timer: { text: 'from the store' } } as RuntimeStore['message'],
      }),
    );
    onTestFinished(() => eventStore.init(makeRuntimeStoreData()));

    await addAutomation(
      makeAutomation({
        title: 'test-carried',
        triggers: [TimerLifeCycle.onStart],
        filter: {
          rule: 'all',
          conditions: [
            { field: 'eventNow.id', operator: 'equals', value: 'finished' },
            { field: 'message.timer.text', operator: 'equals', value: 'from the store' },
          ],
        },
      }),
    );

    triggerAutomations(TimerLifeCycle.onStart, { eventNow: makeOntimeEvent({ id: 'finished' }) });

    expect(httpSpy).toHaveBeenCalledTimes(1);
    expect(httpSpy.mock.calls[0][1].eventNow?.id).toBe('finished');
  });

  describe('logging', () => {
    const infoSpy = vi.mocked(logger.info);

    beforeEach(() => {
      infoSpy.mockClear();
    });

    it('says which automation was sent on an event', () => {
      triggerAutomations(TimerLifeCycle.onLoad);

      expect(infoSpy).toHaveBeenCalledWith('AUTOMATION', 'Automation sent', { title: 'test-osc', trigger: 'onLoad' });
    });

    it('says when an automation was not sent because its filters were not met', async () => {
      await addAutomation(
        makeAutomation({
          title: 'test-filtered',
          triggers: [TimerLifeCycle.onStart],
          filter: { rule: 'all', conditions: [{ field: 'eventNow.title', operator: 'equals', value: 'never' }] },
        }),
      );

      triggerAutomations(TimerLifeCycle.onStart);

      expect(httpSpy).not.toBeCalled();
      expect(infoSpy).toHaveBeenCalledWith('AUTOMATION', 'Automation skipped', {
        reason: 'filters',
        title: 'test-filtered',
        trigger: 'onStart',
      });
    });
  });
});

describe('getAllAutomationEventUsage()', () => {
  it('counts each event once, however many lifecycles it starts the automation on', () => {
    const trigger = (cycle: TimerLifeCycle, automationId: string) => ({ id: cycle, cycle, automationId });
    project.rundowns = {
      morning: makeRundown({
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
      }),
    };
    onTestFinished(() => {
      project.rundowns = {};
    });

    initAutomations();

    expect(getAllAutomationEventUsage()).toStrictEqual({
      lights: [{ rundownId: 'morning', title: 'Morning', eventCount: 2 }],
      sound: [{ rundownId: 'morning', title: 'Morning', eventCount: 1 }],
    });
  });
});

describe('removing an automation which events use', () => {
  let removeSpy = vi.spyOn(rundownService, 'removeAutomationTriggers');
  let used = '';
  let unused = '';

  beforeEach(async () => {
    removeSpy = vi.spyOn(rundownService, 'removeAutomationTriggers').mockResolvedValue();
    project.automation.automations = {};
    used = (await addAutomation(makeAutomation({ title: 'used' }))).id;
    unused = (await addAutomation(makeAutomation({ title: 'unused' }))).id;

    const triggers = [{ id: 'trigger', cycle: TimerLifeCycle.onStart, automationId: used }];
    project.rundowns = {
      morning: makeRundown({ title: 'Morning', entries: { a: makeOntimeEvent({ id: 'a', triggers }) } }),
      noon: makeRundown({ title: 'Noon', entries: { b: makeOntimeEvent({ id: 'b' }) } }),
      evening: makeRundown({ title: 'Evening', entries: { c: makeOntimeEvent({ id: 'c', triggers }) } }),
    };
    initAutomations();
  });

  afterEach(() => {
    project.rundowns = {};
    removeSpy.mockRestore();
  });

  it('refuses to delete the automation while its triggers are kept', async () => {
    await expect(deleteAutomation(used, false)).rejects.toThrow(AutomationUsedByEventError);

    expect(removeSpy).not.toHaveBeenCalled();
    expect(project.automation.automations).toHaveProperty(used);
  });

  it('deletes the automation with its triggers in every rundown which uses it', async () => {
    await deleteAutomation(used, true);

    expect(removeSpy).toHaveBeenCalledExactlyOnceWith(used, ['morning', 'evening']);
    expect(Object.keys(project.automation.automations)).toStrictEqual([unused]);
  });

  it('keeps the automation when its triggers could not be removed', async () => {
    removeSpy.mockRejectedValue(new Error('failed to save'));

    await expect(deleteAutomation(used, true)).rejects.toThrow('failed to save');

    expect(project.automation.automations).toHaveProperty(used);
  });

  it('deletes an automation no event uses without touching the rundowns', async () => {
    await deleteAutomation(unused, false);

    expect(removeSpy).not.toHaveBeenCalled();
    expect(Object.keys(project.automation.automations)).toStrictEqual([used]);
  });

  it.each([
    { target: undefined, expected: ['morning', 'evening'] },
    { target: 'evening', expected: ['evening'] },
    { target: 'noon', expected: [] },
  ])('removes only the triggers, from rundown $target: $expected', async ({ target, expected }) => {
    await deleteAutomationTriggers(used, target);

    expect(removeSpy).toHaveBeenCalledExactlyOnceWith(used, expected);
    expect(project.automation.automations).toHaveProperty(used);
  });
});

describe('testConditions()', () => {
  it('should return true when no filters are provided', () => {
    const result = testConditions([], 'all', {});
    expect(result).toBe(true);
  });

  describe('equals', () => {
    test.each([
      {
        description: 'number and string number',
        value: '10',
        state: 10,
      },
      {
        description: 'string and string',
        value: 'Title',
        state: 'Title',
      },
      {
        description: 'null and empty string',
        value: '',
        state: null,
      },
      {
        description: 'undefined and empty string',
        value: '',
        state: undefined,
      },
      {
        description: 'boolean true and string true',
        value: 'true',
        state: true,
      },
      {
        description: 'boolean false equals string false',
        value: 'false',
        state: false,
      },
      {
        description: 'not case sensitive for strings',
        value: 'title',
        state: 'Title',
      },
      {
        description: 'not case sensitive for booleans',
        value: 'TRUE',
        state: true,
      },
    ])('$description', ({ value, state }) => {
      expect(
        testConditions([{ field: 'test.path', operator: 'equals', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(true);
      expect(
        testConditions([{ field: 'test.path', operator: 'not_equals', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(false);
    });
  });

  describe('not_equals', () => {
    test.each([
      {
        description: 'boolean true and string false',
        value: 'false',
        state: true,
      },
      {
        description: 'boolean false and string true',
        value: 'true',
        state: false,
      },
      {
        description: 'number and non-numeric string',
        value: 'lighting',
        state: 10,
      },
      {
        description: 'number and different number',
        value: '100',
        state: 10,
      },
      {
        description: '10 and 11',
        value: '11',
        state: 10,
      },
      {
        description: '10 and 5',
        value: '5',
        state: 10,
      },
      {
        description: '10 and 1',
        value: '1',
        state: 10,
      },
      {
        description: 'string and substring',
        value: 'lighting',
        state: 'testing-lighting-10',
      },
      {
        description: 'string and different string',
        value: 'sound',
        state: 'testing-lighting-10',
      },
      {
        description: 'null and non-empty string',
        value: 'not-empty',
        state: null,
      },
      {
        description: 'undefined and non-empty string',
        value: 'not-empty',
        state: undefined,
      },
      {
        description: 'undefined and " " string',
        value: ' ',
        state: undefined,
      },
      {
        description: 'boolean false and empty string',
        value: '',
        state: false,
      },
      {
        description: '0 and empty string',
        value: '',
        state: 0,
      },
    ])('$description', ({ value, state }) => {
      expect(
        testConditions([{ field: 'test.path', operator: 'not_equals', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(true);
      expect(
        testConditions([{ field: 'test.path', operator: 'equals', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(false);
    });
  });

  describe('greater_than', () => {
    test.each([
      {
        description: '10 > 5',
        value: '5',
        state: 10,
      },
      {
        description: '10 > 1',
        value: '1',
        state: 10,
      },
      {
        description: '100 > 5',
        value: '5',
        state: 100,
      },
      {
        description: '11 > 10',
        value: '10',
        state: 11,
      },
      {
        description: '0 > -1',
        value: '-1',
        state: 0,
      },
      {
        description: '-100 > -150',
        value: '-150',
        state: -100,
      },
    ])('$description', ({ value, state }) => {
      expect(
        testConditions([{ field: 'test.path', operator: 'greater_than', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(true);
      expect(
        testConditions([{ field: 'test.path', operator: 'less_than', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(false);
    });
  });

  describe('less_than', () => {
    test.each([
      {
        description: '10 > 5',
        value: '10',
        state: 5,
      },
      {
        description: '10 > 1',
        value: '10',
        state: 1,
      },
      {
        description: '100 > 5',
        value: '100',
        state: 5,
      },
      {
        description: '11 > 10',
        value: '11',
        state: 10,
      },
      {
        description: '0 > -1',
        value: '0',
        state: -1,
      },
      {
        description: '-100 > -150',
        value: '-100',
        state: -150,
      },
    ])('$description', ({ value, state }) => {
      expect(
        testConditions([{ field: 'test.path', operator: 'less_than', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(true);
      expect(
        testConditions([{ field: 'test.path', operator: 'greater_than', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(false);
    });
  });

  describe('invalid and edge case for greater/less_than', () => {
    test.each([
      {
        description: 'number and non-numeric string',
        value: 'lighting',
        state: 10,
      },
      {
        description: '0 and empty string',
        value: '',
        state: 0,
      },
      {
        description: 'equal values',
        value: '10',
        state: 10,
      },
      {
        description: 'boolean false and empty string',
        value: '',
        state: false,
      },
      {
        description: 'undefined and non-empty string',
        value: 'not-empty',
        state: undefined,
      },
      {
        description: 'null and non-empty string',
        value: 'not-empty',
        state: null,
      },
      {
        description: 'string and different string',
        value: 'sound',
        state: 'testing-lighting-10',
      },
      {
        description: 'string and substring',
        value: 'lighting',
        state: 'testing-lighting-10',
      },
      {
        description: 'boolean true and uppercase TRUE',
        value: 'TRUE',
        state: true,
      },
      {
        description: 'string and lowercase string',
        value: 'title',
        state: 'Title',
      },
      {
        description: 'boolean false and string true',
        value: 'true',
        state: false,
      },
      {
        description: 'boolean false and string false',
        value: 'false',
        state: false,
      },
      {
        description: 'boolean true and string false',
        value: 'false',
        state: true,
      },
      {
        description: 'string and string',
        value: 'Title',
        state: 'Title',
      },
      {
        description: 'null and empty string',
        value: '',
        state: null,
      },
      {
        description: 'undefined and empty string',
        value: '',
        state: undefined,
      },
      {
        description: 'boolean true and string true',
        value: 'true',
        state: true,
      },
    ])('$description', ({ value, state }) => {
      expect(
        testConditions([{ field: 'test.path', operator: 'less_than', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(false);
      expect(
        testConditions([{ field: 'test.path', operator: 'greater_than', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(false);
    });
  });

  describe('contains', () => {
    test.each([
      {
        description: 'substring in string',
        value: 'lighting',
        state: 'testing-lighting-10',
      },
      {
        description: 'number in string',
        value: '10',
        state: 'testing-lighting-10',
      },
      {
        description: 'digit in string',
        value: '1',
        state: 'testing-lighting-10',
      },
      {
        description: 'empty in empty',
        value: '',
        state: '',
      },
      {
        description: 'empty in not-empty',
        value: '',
        state: '12345', // TODO: is this intended
      },
      {
        description: 'string equals string',
        value: 'Title',
        state: 'Title',
      },
      {
        description: 'case sensitive',
        value: 'title',
        state: 'Title',
      },
      {
        description: 'number does contain string',
        value: '10',
        state: 2105,
      },
    ])('$description', ({ value, state }) => {
      expect(
        testConditions([{ field: 'test.path', operator: 'contains', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(true);
      expect(
        testConditions([{ field: 'test.path', operator: 'not_contains', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(false);
    });
  });

  describe('not_contains', () => {
    test.each([
      {
        description: 'number does not contain substring',
        value: '456',
        state: 12345,
      },
      {
        description: 'substring not in string',
        value: 'sound',
        state: 'testing-lighting-10',
      },
      {
        description: 'string and undefined',
        value: 'sound',
        state: undefined,
      },
      {
        description: 'string and null',
        value: 'sound',
        state: null,
      },
      {
        description: 'boolean true and string true',
        value: 'true',
        state: true,
      },
      {
        description: 'boolean false and string false',
        value: 'false',
        state: false,
      },
    ])('$description', ({ value, state }) => {
      expect(
        testConditions([{ field: 'test.path', operator: 'not_contains', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(true);
      expect(
        testConditions([{ field: 'test.path', operator: 'contains', value }], 'all', {
          test: { path: state },
        } as unknown as RuntimeState),
      ).toBe(false);
    });
  });

  describe('for all filter rule', () => {
    it('should return true when all filters are true', () => {
      const mockStore = makeRuntimeStoreData({
        clock: 10,
        eventNow: makeOntimeEvent({
          title: 'test',
          custom: { av: 'av-value' },
        }) as PlayableEvent,
      });
      const result = testConditions(
        [
          { field: 'clock', operator: 'equals', value: '10' },
          { field: 'eventNow.title', operator: 'equals', value: 'test' },
          { field: 'eventNow.custom.av', operator: 'equals', value: 'av-value' },
        ],
        'all',
        mockStore,
      );
      expect(result).toBe(true);
    });

    it('should return false if any filters are false', () => {
      const mockStore = makeRuntimeStoreData({
        clock: 10,
        eventNow: makeOntimeEvent({
          title: 'test',
          custom: { av: 'not-av-value' },
        }) as PlayableEvent,
      });
      const result = testConditions(
        [
          { field: 'clock', operator: 'equals', value: '11' },
          { field: 'eventNow.title', operator: 'equals', value: 'test' },
          { field: 'eventNow.custom.av', operator: 'equals', value: 'av-value' },
        ],
        'all',
        mockStore,
      );
      expect(result).toBe(false);
    });
  });

  describe('for any filter rule', () => {
    it('should return true when all filters are true', () => {
      const mockStore = makeRuntimeStoreData({
        clock: 10,
        eventNow: makeOntimeEvent({
          title: 'test',
          custom: { av: 'av-value' },
        }) as PlayableEvent,
      });
      const result = testConditions(
        [
          { field: 'clock', operator: 'equals', value: '10' },
          { field: 'eventNow.title', operator: 'equals', value: 'test' },
          { field: 'eventNow.custom.av', operator: 'equals', value: 'av-value' },
        ],
        'any',
        mockStore,
      );
      expect(result).toBe(true);
    });

    it('should return true if any filters are true', () => {
      const mockStore = makeRuntimeStoreData({
        clock: 10,
        eventNow: makeOntimeEvent({
          title: 'not-test',
          custom: { av: 'av-value' },
        }) as PlayableEvent,
      });
      const result = testConditions(
        [
          { field: 'clock', operator: 'equals', value: '11' },
          { field: 'eventNow.title', operator: 'equals', value: 'not-test' },
          { field: 'eventNow.custom.av', operator: 'equals', value: 'av-value' },
        ],
        'any',
        mockStore,
      );
      expect(result).toBe(true);
    });

    it('should return false if all filters are false', () => {
      const mockStore = makeRuntimeStoreData({
        clock: 10,
        eventNow: makeOntimeEvent({ title: 'test' }) as PlayableEvent,
      });
      const result = testConditions(
        [
          { field: 'clock', operator: 'equals', value: '11' },
          { field: 'eventNow.title', operator: 'equals', value: 'not-test' },
        ],
        'any',
        mockStore,
      );
      expect(result).toBe(false);
    });
  });
});
