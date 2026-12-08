import { AutomationDTO, ProjectRundowns, TimerLifeCycle } from 'ontime-types';

import { makeOntimeEvent } from '../../rundown/__mocks__/rundown.mocks.js';
import {
  addAutomation,
  deleteAll,
  deleteAutomation,
  editAutomation,
  editAutomationSettings,
  getAutomations,
  getTriggerIndex,
} from '../automation.dao.js';
import { makeHTTPAction, makeOSCAction } from './testUtils.js';

vi.mock('../../../classes/data-provider/DataProvider.js', () => {
  // Create a small mock store
  let automations = {
    enabledAutomations: true,
    enabledOscIn: true,
    oscPortIn: 8888,
    automations: {},
  };
  return {
    getDataProvider: vi.fn().mockImplementation(() => {
      return {
        getAutomation: vi.fn().mockImplementation(() => automations),
        setAutomation: vi.fn().mockImplementation((newData) => (automations = newData)),
      };
    }),
  };
});

afterAll(() => {
  vi.clearAllMocks();
});

function makeAutomation(automation: Partial<AutomationDTO> = {}): AutomationDTO {
  return {
    title: 'test',
    triggers: [],
    filter: { rule: 'all', conditions: [] },
    outputs: [],
    ...automation,
  };
}

function makeRundownsUsing(automationId: string): ProjectRundowns {
  return {
    'rundown-1': {
      id: 'rundown-1',
      title: 'Rundown 1',
      order: ['1'],
      flatOrder: ['1'],
      entries: {
        '1': makeOntimeEvent({
          id: '1',
          triggers: [{ id: 'trigger-1', cycle: TimerLifeCycle.onClock, automationId }],
        }),
      },
      revision: 1,
    },
  };
}

beforeEach(async () => {
  await deleteAll();
});

describe('addAutomation()', () => {
  it('stores an automation with its triggers', async () => {
    const testData = makeAutomation({
      triggers: [{ cycle: TimerLifeCycle.onLoad }],
      outputs: [makeOSCAction(), makeHTTPAction()],
    });

    const automation = await addAutomation(testData);

    expect(getAutomations()[automation.id]).toStrictEqual({ ...testData, id: automation.id });
  });
});

describe('editAutomation()', () => {
  it('replaces the automation, triggers included', async () => {
    const { id } = await addAutomation(
      makeAutomation({ triggers: [{ cycle: TimerLifeCycle.onStart, skipOnResume: false }] }),
    );

    const edited = await editAutomation(
      id,
      makeAutomation({ title: 'edited', triggers: [{ cycle: TimerLifeCycle.onFinish }] }),
    );

    expect(edited).toMatchObject({ id, title: 'edited', triggers: [{ cycle: TimerLifeCycle.onFinish }] });
    expect(getAutomations()[id]).toStrictEqual(edited);
  });

  it('refuses an automation which does not exist', async () => {
    await expect(editAutomation('missing', makeAutomation())).rejects.toThrow('Automation with id missing not found');
  });
});

describe('deleteAutomation()', () => {
  it('removes the automation with its triggers', async () => {
    const { id } = await addAutomation(
      makeAutomation({ triggers: [{ cycle: TimerLifeCycle.onStart, skipOnResume: false }] }),
    );

    await deleteAutomation(makeRundownsUsing('another-automation'), id);

    expect(getAutomations()).toStrictEqual({});
    expect(getTriggerIndex().get(TimerLifeCycle.onStart)).toBeUndefined();
  });

  it('refuses an automation an event uses', async () => {
    const { id } = await addAutomation(makeAutomation());

    await expect(deleteAutomation(makeRundownsUsing(id), id)).rejects.toThrow(/used in rundown/);
    expect(getAutomations()[id]).toBeDefined();
  });
});

describe('getTriggerIndex()', () => {
  it('follows each kind of write', async () => {
    const { id } = await addAutomation(makeAutomation({ triggers: [{ cycle: TimerLifeCycle.onLoad }] }));
    expect(getTriggerIndex().get(TimerLifeCycle.onLoad)).toStrictEqual([{ automationId: id, skipOnResume: false }]);

    await editAutomation(id, makeAutomation({ triggers: [{ cycle: TimerLifeCycle.onStart, skipOnResume: true }] }));
    expect(getTriggerIndex().get(TimerLifeCycle.onLoad)).toBeUndefined();
    expect(getTriggerIndex().get(TimerLifeCycle.onStart)).toStrictEqual([{ automationId: id, skipOnResume: true }]);

    await editAutomationSettings({
      automations: { [id]: { ...makeAutomation({ triggers: [{ cycle: TimerLifeCycle.onFinish }] }), id } },
    });
    expect(getTriggerIndex().get(TimerLifeCycle.onFinish)).toStrictEqual([{ automationId: id, skipOnResume: false }]);

    await deleteAll();
    expect(getTriggerIndex().size).toBe(0);
  });
});
