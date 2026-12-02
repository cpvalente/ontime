import {
  AutomationSettings,
  CustomField,
  DatabaseModel,
  Day,
  OntimeView,
  Settings,
  TimerLifeCycle,
  URLPreset,
} from 'ontime-types';
import { createDelay, createEvent, createGroup, createMilestone } from 'ontime-utils';

import { makeOntimeEvent, makeRundown } from '../../../api-data/rundown/__mocks__/rundown.mocks.js';
import { makeNewProject } from '../../../models/dataModel.js';
import { safeMerge, stringifyProjectFile } from '../DataProvider.utils.js';

const baseDb = makeNewProject('demo');

describe('safeMerge', () => {
  it('returns existing data if new data is not provided', () => {
    const mergedData = safeMerge(baseDb, {});
    expect(mergedData).toEqual(baseDb);
  });

  it('keeps the id and revision of the existing project', () => {
    const mergedData = safeMerge(baseDb, { projectId: 'another-project', revision: 5 });
    expect(mergedData.projectId).toBe(baseDb.projectId);
    expect(mergedData.revision).toBe(baseDb.revision);
  });

  it('overrides a rundown with the same key', () => {
    const newData = makeRundown({
      id: 'demo',
      entries: {
        '1': makeOntimeEvent({ id: '1', title: 'new title' }),
        '2': makeOntimeEvent({ id: '1', title: 'new title' }),
      },
      order: ['1', '2'],
    });
    const mergedData = safeMerge(baseDb, { rundowns: { demo: newData } });
    expect(mergedData.rundowns.demo).toStrictEqual(newData);
  });

  it('merges a rundown with a new key', () => {
    const newData = makeRundown({
      id: 'rundown',
      entries: {
        '1': makeOntimeEvent({ id: '1', title: 'new title' }),
        '2': makeOntimeEvent({ id: '1', title: 'new title' }),
      },
      order: ['1', '2'],
    });
    const mergedData = safeMerge(baseDb, { rundowns: { rundown: newData } });
    expect(mergedData.rundowns.demo).toStrictEqual(baseDb.rundowns.demo);
    expect(mergedData.rundowns.rundown).toStrictEqual(newData);
  });

  it('merges the project key', () => {
    const mergedData = safeMerge(baseDb, {
      project: {
        title: 'new title',
        info: 'new backstage info',
        custom: [
          {
            title: 'new custom title',
            value: 'new custom value',
          },
        ],
      },
    } as Partial<DatabaseModel>);

    expect(mergedData.project).toStrictEqual({
      title: 'new title',
      description: baseDb.project.description,
      url: baseDb.project.url,
      info: 'new backstage info',
      logo: baseDb.project.logo,
      custom: [
        {
          title: 'new custom title',
          value: 'new custom value',
        },
      ],
    });
  });

  it('merges the settings key', () => {
    const mergedData = safeMerge(baseDb, {
      settings: {
        language: 'pt',
        version: 'new',
      } as Settings,
    });
    expect(mergedData.settings).toStrictEqual({
      version: 'new',
      operatorKey: null,
      editorKey: null,
      timeFormat: baseDb.settings.timeFormat,
      language: 'pt',
      auxTimerNames: baseDb.settings.auxTimerNames,
      phaseThresholds: baseDb.settings.phaseThresholds,
      rundownDefaults: baseDb.settings.rundownDefaults,
    });
  });

  it('should merge the urlPresets key when present', () => {
    const newData = {
      urlPresets: [
        { enabled: true, alias: 'alias1', target: 'timer', search: '', displayInNav: false },
        { enabled: true, alias: 'alias2', target: 'timer', search: '', displayInNav: false },
      ] as URLPreset[],
    };

    const mergedData = safeMerge(baseDb, newData);

    expect(mergedData.urlPresets).toStrictEqual([...baseDb.urlPresets, ...newData.urlPresets]);
  });

  it('normalises imported preset aliases and preserves existing presets when names collide', () => {
    const preset: URLPreset = {
      alias: 'stage',
      target: OntimeView.Timer,
      enabled: true,
      displayInNav: false,
      search: 'title=MainStage',
    };
    const existing = { ...baseDb, urlPresets: [preset] };
    const imported = { ...preset, alias: 'STAGE', search: 'title=OtherStage' };

    const merged = safeMerge(existing, { urlPresets: [imported] });

    expect(merged.urlPresets).toEqual([preset, { ...imported, alias: 'stage-2' }]);
    expect(existing.urlPresets).toEqual([preset]);
    expect(imported.alias).toBe('STAGE');
  });

  it('merges customFields into existing list, appending new fields', () => {
    const existing = {
      ...baseDb,
      customFields: [
        { key: 'lighting', type: 'text', colour: 'red', label: 'lighting' },
        { key: 'sound', type: 'text', colour: 'red', label: 'sound' },
      ] satisfies CustomField[],
    };

    const newData = {
      customFields: [
        { key: 'switcher', type: 'text', colour: '', label: 'switcher' },
        { key: 'vfx', type: 'text', colour: '', label: 'vfx' },
      ] satisfies CustomField[],
    };

    const result = safeMerge(existing, newData);
    expect(result.customFields).toEqual([...existing.customFields, ...newData.customFields]);
  });

  it('overwrites fields with matching keys in their position', () => {
    const existing = {
      ...baseDb,
      customFields: [
        { key: 'lighting', type: 'text', colour: 'red', label: 'lighting' },
        { key: 'sound', type: 'text', colour: 'red', label: 'sound' },
      ] satisfies CustomField[],
    };

    const newData = {
      customFields: [
        { key: 'vfx', type: 'text', colour: '', label: 'vfx' },
        { key: 'lighting', type: 'text', colour: 'blue', label: 'lighting' },
      ] satisfies CustomField[],
    };

    const result = safeMerge(existing, newData);
    expect(result.customFields).toEqual([
      { key: 'lighting', type: 'text', colour: 'blue', label: 'lighting' },
      { key: 'sound', type: 'text', colour: 'red', label: 'sound' },
      { key: 'vfx', type: 'text', colour: '', label: 'vfx' },
    ]);
    expect(existing.customFields[0].colour).toBe('red');
  });

  it('replaces automation settings when provided', () => {
    const existing = {
      ...baseDb,
      automation: {
        enabledAutomations: true,
        enabledOscIn: true,
        oscPortIn: 9000,
        triggers: [
          {
            id: 'trigger-1',
            title: 'Trigger 1',
            trigger: TimerLifeCycle.onStart,
            automationId: 'automation-1',
          },
        ],
        automations: {
          'automation-1': {
            id: 'automation-1',
            title: 'Automation 1',
            filterRule: 'all',
            filters: [],
            outputs: [],
          },
        } satisfies AutomationSettings['automations'],
      },
    };

    const newAutomation: AutomationSettings = {
      enabledAutomations: false,
      enabledOscIn: false,
      oscPortIn: 7777,
      triggers: [
        {
          id: 'trigger-2',
          title: 'Trigger 2',
          trigger: TimerLifeCycle.onStop,
          automationId: 'automation-2',
        },
      ],
      automations: {
        'automation-2': {
          id: 'automation-2',
          title: 'Automation 2',
          filterRule: 'any',
          filters: [],
          outputs: [],
        },
      },
    };

    const result = safeMerge(existing, { automation: newAutomation });

    expect(result.automation).toStrictEqual(newAutomation);
  });
});

describe('stringifyProjectFile()', () => {
  it('stores only the user input of the rundowns', () => {
    const group = {
      ...createGroup({ id: 'group', entries: ['event', 'delay', 'milestone'] }),
      timeStart: 0,
      duration: 10,
    };
    const event = {
      ...createEvent({ id: 'event', title: 'Intro' })!,
      parent: 'group',
      delay: 5,
      gap: 1,
      dayOffset: 1 as Day,
    };
    const delay = createDelay({ id: 'delay', duration: 5, parent: 'group' });
    const milestone = createMilestone({ id: 'milestone', parent: 'group' });
    const project = makeNewProject('demo');
    project.rundowns = {
      show: makeRundown({ id: 'show', order: ['group'], entries: { group, event, delay, milestone } }),
    };

    const {
      timeStart: _timeStart,
      timeEnd: _timeEnd,
      duration: _duration,
      isFirstLinked: _linked,
      ...storedGroup
    } = group;
    const { parent: _eventParent, delay: _delay, gap: _gap, dayOffset: _dayOffset, ...storedEvent } = event;
    const { parent: _delayParent, ...storedDelay } = delay;
    const { parent: _milestoneParent, ...storedMilestone } = milestone;
    expect(JSON.parse(stringifyProjectFile(project))).toStrictEqual({
      ...JSON.parse(JSON.stringify(project)),
      rundowns: {
        show: {
          id: 'show',
          title: project.rundowns.show.title,
          order: ['group'],
          entries: { group: storedGroup, event: storedEvent, delay: storedDelay, milestone: storedMilestone },
          revision: 0,
        },
      },
    });
  });
});
