import {
  AutomationFilter,
  AutomationOutput,
  DatabaseModel,
  OntimeView,
  TimeOfDay,
  TimerLifeCycle,
  TimerPhase,
} from 'ontime-types';
import {
  MILLIS_PER_MINUTE,
  dayInMs,
  defaultRundownDefaults,
  defaultTeleprompterSettings,
  scriptSourceOfCustomField,
} from 'ontime-utils';

import {
  holdingSlide,
  lobbyCountdownIds,
  makeRehearsalRundown,
  makeStageRundown,
  wrapUpAutomationId,
} from './demoRundowns.js';

const wrapUpMessage = 'Please wrap up';

// a message which someone typed stays
const wrapUpIsShown: AutomationFilter[] = [
  { field: 'message.timer.secondarySource', operator: 'equals', value: 'secondary' },
  { field: 'message.secondary', operator: 'equals', value: wrapUpMessage },
];
const clearSecondary: AutomationOutput[] = [
  { type: 'ontime', action: 'message-secondary', secondarySource: null, text: '' },
];

/** The demo show starts at the next half hour, so it makes sense to play or roll it right away */
function getNextHalfHour(timeOfDay: TimeOfDay): TimeOfDay {
  const halfHour = 30 * MILLIS_PER_MINUTE;
  return ((Math.ceil(timeOfDay / halfHour) * halfHour) % dayInMs) as TimeOfDay;
}

/** each project made from the demo gets its own id */
export function makeDemoProject(timeOfDay: TimeOfDay): Omit<DatabaseModel, 'projectId'> {
  const start = getNextHalfHour(timeOfDay);

  return {
    revision: 0,
    rundowns: {
      default: makeStageRundown(start),
      rehearsal: makeRehearsalRundown(start),
    },
    project: {
      title: 'Northlight Launch Event',
      description: 'The Ontime demo project: a launch event for 400 guests, streamed live',
      url: 'https://docs.getontime.no/',
      info: 'MAIN HALL\nGreen room: Level 2 · Room 204\nCrew catering: Backstage, all day',
      logo: 'ontime-logo.png',
      custom: [
        {
          title: 'Guest information',
          value:
            'Guest Wi-Fi: Northlight\nCoffee is served in the lobby during the break.\nOur team at the information desk can help with accessibility and directions.',
          url: '',
        },
        {
          title: 'Stage screens',
          value: 'Use 16:9 slides, and check in with the AV team before your session.',
          url: holdingSlide,
        },
      ],
    },
    settings: {
      version: '-',
      editorKey: null,
      operatorKey: null,
      timeFormat: '24',
      language: 'en',
      auxTimerNames: ['Q&A', 'Break', 'Reset'],
      phaseThresholds: {
        warning: { unit: 'percent', value: 20 },
        danger: { unit: 'percent', value: 10 },
      },
      rundownDefaults: { ...defaultRundownDefaults },
    },
    viewSettings: {
      overrideStyles: false,
    },
    urlPresets: [
      {
        enabled: true,
        alias: 'camera-operator',
        target: OntimeView.Operator,
        search: 'main=title&secondary-src=note&subscribe=Video&showStart=true&hidePast=true',
        displayInNav: true,
      },
      {
        enabled: true,
        alias: 'lobby',
        target: OntimeView.Countdown,
        search: lobbyCountdownIds.map((id) => `sub=${id}`).join('&'),
        displayInNav: true,
      },
      {
        enabled: true,
        alias: 'video-team',
        target: OntimeView.Cuesheet,
        search: '',
        displayInNav: true,
        options: {
          read: 'flag,cue,timeStart,timeEnd,duration,title,note,custom-Status,custom-Video,custom-Slide',
          write: 'custom-Status,custom-Video',
        },
      },
    ],
    customFields: [
      {
        key: 'Status',
        type: 'option',
        colour: '#779BE7',
        label: 'Status',
        options: [
          { label: 'Ready', colour: '#339E4E' },
          { label: 'In review', colour: '#FFAB33' },
          { label: 'Missing', colour: '#ED3333' },
          { label: 'Not needed', colour: '' },
        ],
      },
      { key: 'Video', type: 'text', colour: '#FFAB33', label: 'Video' },
      { key: 'Audio', type: 'text', colour: '#339E4E', label: 'Audio' },
      { key: 'Slide', type: 'image', colour: '#3E75E8', label: 'Slide' },
      { key: 'Script', type: 'text', colour: '#A790F5', label: 'Script' },
    ],
    automation: {
      enabledAutomations: true,
      enabledOscIn: false,
      oscPortIn: 8888,
      triggers: [
        {
          id: 'clear-on-load',
          title: 'Clear the wrap up message',
          trigger: TimerLifeCycle.onLoad,
          automationId: 'clear-wrap-up',
        },
        {
          id: 'clear-on-stop',
          title: 'Clear the wrap up message',
          trigger: TimerLifeCycle.onStop,
          automationId: 'clear-wrap-up',
        },
        {
          id: 'clear-on-added-time',
          title: 'Clear the wrap up message when there is time again',
          trigger: TimerLifeCycle.onUpdate,
          automationId: 'clear-added-time',
        },
      ],
      automations: {
        [wrapUpAutomationId]: {
          id: wrapUpAutomationId,
          title: 'Ask the speaker to wrap up',
          filterRule: 'all',
          filters: [],
          outputs: [{ type: 'ontime', action: 'message-secondary', secondarySource: 'secondary', text: wrapUpMessage }],
        },
        'clear-wrap-up': {
          id: 'clear-wrap-up',
          title: 'Clear the wrap up message',
          filterRule: 'all',
          filters: wrapUpIsShown,
          outputs: clearSecondary,
        },
        'clear-added-time': {
          id: 'clear-added-time',
          title: 'Clear the wrap up message when there is time again',
          filterRule: 'all',
          filters: [...wrapUpIsShown, { field: 'timer.phase', operator: 'equals', value: TimerPhase.Default }],
          outputs: clearSecondary,
        },
      },
    },
    // the presenters read the Script field, the note holds production notes
    teleprompter: { ...defaultTeleprompterSettings, script: scriptSourceOfCustomField('Script') },
  };
}
