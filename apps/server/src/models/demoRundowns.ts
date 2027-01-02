import {
  OntimeEntry,
  OntimeEvent,
  OntimeGroup,
  OntimeMilestone,
  Rundown,
  TimeOfDay,
  TimeStrategy,
  TimerLifeCycle,
  Trigger,
} from 'ontime-types';
import { MILLIS_PER_MINUTE, dayInMs, eventDef, groupDef, milestoneDef } from 'ontime-utils';

export const wrapUpAutomationId = 'wrap-up';

export const lobbyCountdownIds = ['keynote', 'break', 'panel', 'awards', 'closing'];

const slide = (name: string) => `https://www.getontime.no/images/aux/demo-northlight-${name}.webp`;
export const holdingSlide = slide('holding');

const colours = {
  grey: '#9d9d9d',
  lightGrey: '#ececec',
  blue: '#3E75E8',
  lightBlue: '#779BE7',
  violet: '#8064E1',
  lightViolet: '#A790F5',
  green: '#339E4E',
  lightGreen: '#77C785',
  orange: '#FFAB33',
  red: '#ED3333',
};

/**
 * What the presenters read from the teleprompter, kept in the Script custom field
 * They introduce Ontime, in the words of its website and readme, and the teleprompter they are read from
 */
const welcomeScript = [
  'Welcome to Ontime.',
  '',
  'Ontime is a rundown and event timer for live productions. It keeps every department on the same time.',
  '',
  '[PAUSE]',
  '',
  'The rundown is the source of truth. One change updates every screen.',
  '',
  'Every department fills its own columns. One document, not three spreadsheets.',
  '',
  'When the show runs late, the right people see it.',
  '',
  'And these words? They come from the same rundown.',
].join('\n');

const keynoteScript = [
  'This is the Ontime teleprompter.',
  '',
  'The script lives in the rundown, beside the cues and the timings.',
  '',
  'Start an event, and the timer, the backstage screens and the prompter move as one.',
  '',
  'Move an event, and its script goes with it.',
  '',
  'Edit a line during the show, and the presenter keeps their place.',
].join('\n');

const demoScript = [
  'One script, many screens.',
  '',
  'Linked screens share one clock with your timers.',
  '',
  'Every screen, on the same line.',
  '',
  'Run it by hand, or from Companion, next to the rest of your show.',
  '',
  'Ontime keeps everyone in sync.',
].join('\n');

const closingScript = [
  'Thank you for trying Ontime.',
  '',
  'Run it locally, self-host it, or use Ontime Cloud.',
  '',
  'Connect it to your show with OSC, HTTP, WebSocket or Companion.',
  '',
  'You will find the documentation at docs.getontime.no, and our community on Discord and GitHub.',
  '',
  '[PAUSE]',
  '',
  'Have a great show.',
].join('\n');

type DemoEvent = Partial<OntimeEvent> & Pick<OntimeEvent, 'id' | 'cue' | 'title'> & { minutes: number };
type DemoMilestone = Partial<OntimeMilestone> & Pick<OntimeMilestone, 'id' | 'cue' | 'title'> & { minutes?: never };
type DemoGroup = Partial<Omit<OntimeGroup, 'entries'>> &
  Pick<OntimeGroup, 'id' | 'title' | 'colour'> & { entries: (DemoEvent | DemoMilestone)[] };

function makeRundown(id: string, title: string, start: TimeOfDay, groups: DemoGroup[]): Rundown {
  const entries: Record<string, OntimeEntry> = {};
  let nextStart: number = start;
  let isFirst = true;

  for (const { entries: children, ...group } of groups) {
    entries[group.id] = {
      ...groupDef,
      ...group,
      entries: children.map((child) => child.id),
    };

    for (const child of children) {
      if (child.minutes === undefined) {
        entries[child.id] = { ...milestoneDef, ...child, parent: group.id };
        continue;
      }

      const { minutes, ...event } = child;
      const duration = minutes * MILLIS_PER_MINUTE;
      const timeEnd = (nextStart + duration) % dayInMs;
      entries[child.id] = {
        ...eventDef,
        ...event,
        timeStart: nextStart,
        timeEnd,
        duration,
        linkStart: !isFirst,
        parent: group.id,
      };
      isFirst = false;
      if (!event.skip) nextStart = timeEnd;
    }
  }

  return {
    id,
    title,
    order: groups.map((group) => group.id),
    flatOrder: groups.flatMap((group) => [group.id, ...group.entries.map((child) => child.id)]),
    entries,
    revision: 0,
  };
}

function wrapUpTrigger(eventId: string): Trigger {
  return {
    id: `${eventId}-wrap-up`,
    title: 'Ask the speaker to wrap up',
    trigger: TimerLifeCycle.onWarning,
    automationId: wrapUpAutomationId,
  };
}

export function makeStageRundown(start: TimeOfDay): Rundown {
  return makeRundown('default', 'Main Stage', start, [
    {
      id: 'doors',
      title: 'Doors',
      colour: colours.grey,
      entries: [
        {
          id: 'walk-in',
          cue: '1.1',
          title: 'Walk-in music',
          note: 'House lights at half, holding slide on screens',
          minutes: 30,
          colour: colours.grey,
          custom: {
            Status: 'Ready',
            Video: 'Holding slide',
            Audio: 'Walk-in playlist',
            Slide: holdingSlide,
          },
        },
        {
          id: 'standby-opening',
          cue: 'Standby',
          title: 'Host and speakers ready side stage',
          colour: colours.lightGrey,
        },
      ],
    },
    {
      id: 'opening',
      title: 'Opening',
      colour: colours.blue,
      targetDuration: 40 * MILLIS_PER_MINUTE,
      entries: [
        {
          id: 'film',
          cue: '2.1',
          title: 'Opening film',
          note: 'Stream goes live, house lights out',
          minutes: 2,
          colour: colours.lightBlue,
          custom: {
            Status: 'Ready',
            Video: 'Play Opening.mp4 on all screens',
            Audio: 'Film sound, mics muted',
          },
        },
        {
          id: 'welcome',
          cue: '2.2',
          title: 'Welcome',
          note: 'Emma Thompson',
          minutes: 8,
          colour: colours.lightBlue,
          custom: {
            Status: 'Ready',
            Video: 'CAM 1 wide, then CAM 2 close-up',
            Audio: 'Headset 1',
            Script: welcomeScript,
          },
        },
        {
          id: 'keynote',
          cue: '2.3',
          title: 'Keynote: Meet Northlight',
          note: 'Sophia Patel',
          minutes: 25,
          flag: true,
          colour: colours.lightBlue,
          custom: {
            Status: 'Ready',
            Video: 'CAM 2 close-up\nSlides on LED wall',
            Audio: 'Headset 2',
            Slide: slide('keynote'),
            Script: keynoteScript,
          },
          triggers: [wrapUpTrigger('keynote')],
        },
        {
          id: 'demo',
          cue: '2.4',
          title: 'Live demo',
          note: 'Liam Carter + Sophia Patel',
          minutes: 10,
          colour: colours.lightBlue,
          custom: {
            Status: 'In review',
            Video: 'CAM 3 handheld on the demo table',
            Audio: 'Headset 2 + 3',
            Script: demoScript,
          },
        },
      ],
    },
    {
      id: 'break',
      title: 'Break',
      colour: colours.grey,
      entries: [
        {
          id: 'coffee',
          cue: '3.1',
          title: 'Coffee break',
          note: 'Coffee in the lobby, stage set for the panel',
          minutes: 20,
          colour: colours.grey,
          custom: {
            Status: 'Ready',
            Video: 'Holding slide, countdown on stream',
            Audio: 'Break playlist',
            Slide: holdingSlide,
          },
        },
        {
          id: 'standby-panel',
          cue: 'Standby',
          title: 'Panel guests ready side stage',
          colour: colours.lightGrey,
        },
      ],
    },
    {
      id: 'conversations',
      title: 'Conversations',
      colour: colours.violet,
      entries: [
        {
          id: 'panel',
          cue: '4.1',
          title: 'Panel: The future of live',
          note: 'Emma Thompson with Ethan Brooks, Maya Lindqvist and Lucas Bennett',
          minutes: 30,
          colour: colours.lightViolet,
          custom: {
            Status: 'In review',
            Video: 'CAM 1 wide, cut to whoever speaks\nName captions',
            Audio: 'Handheld 1 to 4',
            Slide: slide('panel'),
          },
          triggers: [wrapUpTrigger('panel')],
        },
        {
          id: 'questions',
          cue: '4.2',
          title: 'Audience Q&A',
          note: 'Two runners with microphones in the room',
          minutes: 10,
          colour: colours.lightViolet,
          custom: {
            Status: 'Not needed',
            Video: 'CAM 3 handheld on the audience',
            Audio: 'Handheld 5 + 6 for the room',
          },
        },
        {
          id: 'backup-film',
          cue: '4.3',
          title: 'Backup: Behind the scenes film',
          note: 'Only if the changeover needs more time',
          minutes: 4,
          skip: true,
          colour: colours.lightViolet,
          custom: {
            Status: 'Ready',
            Video: 'Play BehindTheScenes.mp4',
            Audio: 'Film sound, mics muted',
          },
        },
        {
          id: 'changeover',
          cue: '4.4',
          title: 'Stage changeover',
          note: 'Chairs out, lectern and award table in',
          minutes: 5,
          colour: colours.orange,
          custom: {
            Status: 'Not needed',
            Video: 'Sponsor loop',
            Audio: 'Break playlist',
          },
        },
      ],
    },
    {
      id: 'finale',
      title: 'Finale',
      colour: colours.green,
      entries: [
        {
          id: 'story',
          cue: '5.1',
          title: 'Customer story',
          note: 'Maya Lindqvist',
          minutes: 15,
          colour: colours.lightGreen,
          custom: {
            Status: 'Missing',
            Video: 'CAM 2 close-up\nSlides on LED wall',
            Audio: 'Headset 3',
          },
          triggers: [wrapUpTrigger('story')],
        },
        {
          id: 'awards',
          cue: '5.2',
          title: 'Northlight Awards',
          note: 'Emma Thompson + three winners from the audience',
          minutes: 15,
          flag: true,
          colour: colours.lightGreen,
          custom: {
            Status: 'In review',
            Video: 'CAM 1 wide\nWinner captions',
            Audio: 'Headset 1, handheld 1 at the lectern\nFanfare x3',
            Slide: slide('awards'),
          },
        },
        {
          id: 'closing',
          cue: '5.3',
          title: 'Closing',
          note: 'Emma Thompson. The stream ends on time, whatever happens',
          minutes: 10,
          timeStrategy: TimeStrategy.LockEnd,
          countToEnd: true,
          colour: colours.red,
          custom: {
            Status: 'Ready',
            Video: 'CAM 1 wide, fade to end card',
            Audio: 'Headset 1, then walk-out music',
            Script: closingScript,
          },
        },
        {
          id: 'strike',
          cue: 'Strike',
          title: 'Doors open, AV strike starts',
          colour: colours.lightGrey,
        },
      ],
    },
  ]);
}

export function makeRehearsalRundown(start: TimeOfDay): Rundown {
  return makeRundown('rehearsal', 'Rehearsal', start, [
    {
      id: 'checks',
      title: 'Checks',
      colour: colours.grey,
      entries: [
        {
          id: 'comms-check',
          cue: 'R1',
          title: 'Comms and sound check',
          note: 'All departments on headset',
          minutes: 10,
          colour: colours.grey,
          custom: { Audio: 'Headset 1 to 3, handheld 1 to 6' },
        },
        {
          id: 'screen-check',
          cue: 'R2',
          title: 'Screens and films',
          note: 'Play the first 10 seconds of each film',
          minutes: 10,
          colour: colours.grey,
          custom: { Video: 'Opening.mp4, BehindTheScenes.mp4', Slide: holdingSlide },
        },
      ],
    },
    {
      id: 'walk-through',
      title: 'Walk-through',
      colour: colours.blue,
      entries: [
        {
          id: 'rehearse-keynote',
          cue: 'R3',
          title: 'Keynote and live demo',
          note: 'Sophia Patel + Liam Carter, first and last slide only',
          minutes: 20,
          colour: colours.lightBlue,
          custom: { Video: 'CAM 2 and 3 positions', Audio: 'Headset 2 + 3' },
        },
        {
          id: 'rehearse-changeover',
          cue: 'R4',
          title: 'Stage changeover, timed',
          note: 'Panel chairs out, lectern in. It has to fit in 5 minutes',
          minutes: 10,
          colour: colours.orange,
        },
        {
          id: 'rehearse-awards',
          cue: 'R5',
          title: 'Awards walk-on',
          note: 'Emma Thompson, with crew as the winners',
          minutes: 10,
          colour: colours.lightBlue,
          custom: { Video: 'Winner captions', Audio: 'Fanfare x3' },
        },
      ],
    },
  ]);
}
