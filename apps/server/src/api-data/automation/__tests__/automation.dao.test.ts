import { AutomationDTO, ProjectRundowns, TimerLifeCycle } from 'ontime-types';

import { makeOntimeEvent } from '../../rundown/__mocks__/rundown.mocks.js';
import {
  addAutomation,
  deleteAll,
  deleteAutomation,
  editAutomation,
  getAutomationSettings,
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
      triggers: [TimerLifeCycle.onLoad],
      outputs: [makeOSCAction(), makeHTTPAction()],
    });

    const automation = await addAutomation(testData);

    expect(getAutomationSettings().automations[automation.id]).toStrictEqual({ ...testData, id: automation.id });
  });
});

describe('editAutomation()', () => {
  it('replaces the automation, triggers included', async () => {
    const { id } = await addAutomation(makeAutomation({ triggers: [TimerLifeCycle.onStart] }));

    const edited = await editAutomation(id, makeAutomation({ title: 'edited', triggers: [TimerLifeCycle.onFinish] }));

    expect(edited).toMatchObject({ id, title: 'edited', triggers: [TimerLifeCycle.onFinish] });
    expect(getAutomationSettings().automations[id]).toStrictEqual(edited);
  });

  it('refuses an automation which does not exist', async () => {
    await expect(editAutomation('missing', makeAutomation())).rejects.toThrow('Automation with id missing not found');
  });
});

describe('deleteAutomation()', () => {
  it('removes the automation with its triggers', async () => {
    const { id } = await addAutomation(makeAutomation({ triggers: [TimerLifeCycle.onStart] }));

    await deleteAutomation(makeRundownsUsing('another-automation'), id);

    expect(getAutomationSettings().automations).toStrictEqual({});
  });

  it('refuses an automation an event uses', async () => {
    const { id } = await addAutomation(makeAutomation());

    await expect(deleteAutomation(makeRundownsUsing(id), id)).rejects.toThrow(/used in rundown/);
    expect(getAutomationSettings().automations[id]).toBeDefined();
  });
});
