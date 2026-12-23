// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EndAction, OntimeEvent, SupportedEntry, TimerType } from 'ontime-types';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { CUSTOM_FIELDS } from '../../../../common/api/constants';

const batchUpdateEvents = vi.fn();
const updateEntry = vi.fn();

vi.mock('../../../../common/context/EntryActionsContext', () => ({
  useEntryActionsContext: () => ({ batchUpdateEvents, updateEntry }),
}));

const makeEvent = (patch: Partial<OntimeEvent>) =>
  ({
    type: SupportedEntry.Event,
    title: '',
    note: '',
    colour: '',
    flag: false,
    endAction: EndAction.None,
    countToEnd: false,
    timerType: TimerType.CountDown,
    timeStart: 0,
    timeEnd: 0,
    duration: 0,
    delay: 0,
    timeWarning: null,
    timeDanger: null,
    triggers: [],
    custom: {},
    ...patch,
  }) as OntimeEvent;

const events = [
  makeEvent({ id: 'a', title: 'Opening', note: 'same', flag: true, custom: { light: 'red' } }),
  makeEvent({ id: 'b', title: 'Closing', note: 'same' }),
];

let root: Root;
let container: HTMLDivElement;
let EventEditor: typeof import('../EventEditor').default;

beforeAll(async () => {
  // test files share modules, a copy another file loaded would not see the mocks above
  vi.resetModules();
  ({ default: EventEditor } = await import('../EventEditor'));
});

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  batchUpdateEvents.mockClear();
  updateEntry.mockClear();
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await renderEditor(events);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function renderEditor(edited: OntimeEvent[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { enabled: false } } });
  queryClient.setQueryData(CUSTOM_FIELDS, [{ key: 'light', type: 'text', label: 'Light', colour: '' }]);
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <EventEditor events={edited} />
      </QueryClientProvider>,
    ),
  );
}

const getField = (id: string) => document.getElementById(id) as HTMLInputElement | HTMLTextAreaElement;

async function type(id: string, value: string) {
  const field = getField(id);
  const prototype = Object.getPrototypeOf(field);
  await act(async () => {
    field.focus();
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(field, value);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => field.blur());
}

describe('EventEditor with one event', () => {
  it('edits the event by itself, its schedule and cue included', async () => {
    await renderEditor([events[0]]);
    await type('title', 'Interval');

    expect(updateEntry).toHaveBeenCalledExactlyOnceWith({ id: 'a', title: 'Interval' });
    expect(batchUpdateEvents).not.toHaveBeenCalled();
    expect(container.querySelector('[data-testid="time-input-timeStart"]')?.closest('fieldset')?.disabled).toBe(false);
    expect(getField('cue').disabled).toBe(false);
  });
});

describe('EventEditor with several events', () => {
  it('shows the values the events share, and marks the ones which differ', () => {
    expect(getField('note').value).toBe('same');
    expect(getField('title').value).toBe('');
    expect(getField('title').placeholder).toBe('Multiple');
    // an event without a value differs from one with it
    expect(getField('custom-light').placeholder).toBe('Multiple');
  });

  it('sends only the changed field, to all the events', async () => {
    await type('title', 'Interval');
    await type('custom-light', 'blue');

    expect(batchUpdateEvents.mock.calls).toStrictEqual([
      [{ title: 'Interval' }, ['a', 'b']],
      [{ custom: { light: 'blue' } }, ['a', 'b']],
    ]);
    expect(updateEntry).not.toHaveBeenCalled();
  });

  it('turns a switch on for all when only some are on', async () => {
    await act(async () => getField('flag').click());
    expect(batchUpdateEvents).toHaveBeenCalledExactlyOnceWith({ flag: true }, ['a', 'b']);
  });

  // there is no undo, so a stray space must not empty the values
  it('keeps values which differ when the field is left blank', async () => {
    await type('title', ' ');
    expect(batchUpdateEvents).not.toHaveBeenCalled();
  });

  it('does not let one schedule or cue reach several events', () => {
    const schedule = container.querySelector('[data-testid="time-input-timeStart"]');
    expect(schedule?.closest('fieldset')?.disabled).toBe(true);
    expect(getField('cue').disabled).toBe(true);
  });
});
