import type { TeleprompterScriptEvent } from 'ontime-types';
import { makeTeleprompterLayout } from 'ontime-utils';

import {
  composeFlip,
  filterToLoadedEvent,
  rowInLayout,
  toTeleprompterPayload,
  wheelToLines,
} from '../teleprompter.utils';

function makeEvent(id: string): TeleprompterScriptEvent {
  return { id, cue: id, title: id, lines: [{ kind: 'text', text: `${id} text`, start: 0 }] };
}

describe('composeFlip()', () => {
  test.each([
    [{ flipH: true, flipV: false }, false, { flipH: true, flipV: false }],
    [{ flipH: false, flipV: false }, true, { flipH: true, flipV: true }],
    [{ flipH: true, flipV: false }, true, { flipH: false, flipV: true }],
    [{ flipH: true, flipV: true }, true, { flipH: false, flipV: false }],
  ])('view flips %j with Flip Screen %s show as %j', (view, isMirrored, expected) => {
    expect(composeFlip(view.flipH, view.flipV, isMirrored)).toEqual(expected);
  });
});

describe('filterToLoadedEvent()', () => {
  const events = [makeEvent('a'), makeEvent('b')];

  test('shows the loaded event alone', () => {
    expect(filterToLoadedEvent(events, 'b')).toEqual({ events: [events[1]] });
  });

  test('says what it waits for while nothing is loaded, or the loaded event is not in the script', () => {
    expect(filterToLoadedEvent(events, null)).toEqual({ waiting: 'nothing-loaded' });
    expect(filterToLoadedEvent(events, 'skipped')).toEqual({ waiting: 'no-script' });
  });
});

describe('wheelToLines()', () => {
  test.each([
    ['pixels', 120, 0, 2],
    ['lines', 3, 1, 3],
    ['pages', 1, 2, 10],
  ])('converts a wheel moving in %s', (_, delta, mode, lines) => {
    expect(wheelToLines(delta, mode, 60, 10)).toBe(lines);
  });
});

describe('toTeleprompterPayload()', () => {
  test.each([
    [{ type: 'toggle' }, 'toggle'],
    [{ type: 'goto', target: 'loaded' }, { goto: 'loaded' }],
    [{ type: 'mode', mode: 'toggle' }, { mode: 'toggle' }],
    [{ type: 'scroll', lines: -1 }, { scroll: -1 }],
    [{ type: 'speedBy', value: 5 }, { speedBy: 5 }],
    [{ type: 'speed', value: 20 }, { speed: 20 }],
    [{ type: 'blackout', blackout: 'toggle' }, { blackout: 'toggle' }],
    [{ type: 'blackout', blackout: 'on' }, { blackout: 'on' }],
  ] as const)('a controller sends %j as %j', (command, payload) => {
    expect(toTeleprompterPayload(command)).toEqual(payload);
  });
});

describe('rowInLayout()', () => {
  // each event is one row: a, b, c
  const script = makeTeleprompterLayout([makeEvent('a'), makeEvent('b'), makeEvent('c')]);

  test('places a row of the script in a screen showing only some events', () => {
    const onlyB = makeTeleprompterLayout([makeEvent('b')]);
    expect(rowInLayout(1.5, script, onlyB)).toBe(0.5);
    expect(rowInLayout(2.5, script, onlyB)).toBeNull();
    expect(rowInLayout(2.5, script, script)).toBe(2.5);
  });

  test('places a row of a screen showing only some events back in the script', () => {
    const onlyB = makeTeleprompterLayout([makeEvent('b')]);
    expect(rowInLayout(0.5, onlyB, script)).toBe(1.5);
  });
});
