import { type CustomFields, TimeStrategy, TimerLifeCycle, TimerType } from 'ontime-types';
import { createDelay, createGroup, createMilestone } from 'ontime-utils';

import { makeFixtureEvent, makeFixtureProject, makeFixtureRundown, timeOfDay } from './fixtureProject.js';

const customFields: CustomFields = [
  { key: 'Video', type: 'text', colour: '#FFAB33', label: 'Video' },
  { key: 'Slide', type: 'image', colour: '#ED3333', label: 'Slide' },
  {
    key: 'Status',
    type: 'option',
    colour: '#779BE7',
    label: 'Status',
    options: [
      { label: 'Ready', colour: '#339E4E' },
      { label: 'Missing', colour: '#ED3333' },
    ],
  },
];

/** a conference day using every entry type, event option and custom field type */
export const allEntryTypes = makeFixtureProject(
  'All entry types',
  [
    makeFixtureRundown('main', 'Conference day', [
      createMilestone({ id: 'doors', title: 'Doors open', cue: 'M1' }),
      makeFixtureEvent('welcome', 'Welcome', '09:00', 10, { flag: true, custom: { Video: 'Intro loop' } }),
      // longer than the gap after welcome, so it moves the opening group
      createDelay({ id: 'late-start', duration: 8 * 60_000 }),
      {
        group: createGroup({ id: 'opening', title: 'Opening', colour: '#3E75E8' }),
        entries: [
          makeFixtureEvent('keynote', 'Keynote', '09:15', 30, {
            triggers: [{ id: 'keynote-end', cycle: TimerLifeCycle.onFinish, automationId: 'load-next' }],
            custom: { Slide: 'https://example.com/keynote.png', Status: 'Ready' },
          }),
          createMilestone({ id: 'keynote-done', title: 'Keynote done' }),
          createDelay({ id: 'stage-reset', duration: 2 * 60_000 }),
          makeFixtureEvent('panel', 'Panel', '09:45', 40, { linkStart: true, custom: { Status: 'Missing' } }),
          makeFixtureEvent('panel-qa', 'Panel Q&A', '10:25', 10, { timeWarning: 120_000, timeDanger: 30_000 }),
        ],
      },
      { group: createGroup({ id: 'standby', title: 'Standby' }), entries: [] },
      makeFixtureEvent('coffee', 'Coffee', '10:40', 20, { skip: true, timerType: TimerType.Clock }),
      {
        group: createGroup({ id: 'workshops', title: 'Workshops', targetDuration: 2 * 60 * 60_000 }),
        entries: [
          makeFixtureEvent('workshop-a', 'Workshop A', '11:00', 50, { countToEnd: true }),
          makeFixtureEvent('workshop-b', 'Workshop B', '11:50', 40, { timerType: TimerType.CountUp }),
          makeFixtureEvent('workshop-c', 'Workshop C', '12:30', 25, {
            triggers: [{ id: 'workshop-end', cycle: TimerLifeCycle.onFinish, automationId: 'start-next' }],
          }),
          makeFixtureEvent('workshop-wrap', 'Wrap up', '12:55', 5, { linkStart: true }),
        ],
      },
      // a gap before lunch
      makeFixtureEvent('lunch', 'Lunch', '13:30', 60, { timerType: TimerType.None }),
      makeFixtureEvent('awards', 'Awards', '14:30', 30, {
        note: 'Envelopes with the stage manager',
        timeStrategy: TimeStrategy.LockEnd,
        timeEnd: timeOfDay('15:00'),
      }),
      createMilestone({ id: 'curtain', title: 'Curtain', cue: 'M2' }),
      makeFixtureEvent('closing', 'Closing', '15:00', 15, { flag: true }),
    ]),
    makeFixtureRundown('backup', 'Backup plan', [
      makeFixtureEvent('backup-a', 'Short keynote', '09:00', 20),
      makeFixtureEvent('backup-b', 'Short panel', '09:20', 20),
    ]),
  ],
  { customFields },
);
