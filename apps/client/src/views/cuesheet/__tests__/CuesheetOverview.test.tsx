// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  OntimeEvent,
  Playback,
  ProjectRundownsList,
  Rundown,
  SupportedEntry,
  TimerPhase,
  runtimeStorePlaceholder,
} from 'ontime-types';
import { MILLIS_PER_HOUR, MILLIS_PER_MINUTE } from 'ontime-utils';
import { act } from 'react';
import { type Root, createRoot } from 'react-dom/client';

import { PROJECT_DATA, PROJECT_RUNDOWNS, getRundownQueryKey } from '../../../common/api/constants';
import { RundownScopeProvider } from '../../../common/context/RundownScopeContext';
import { runtimeStore } from '../../../common/stores/runtime';
import { AppMode } from '../../../ontimeConfig';
import CuesheetOverview from '../cuesheet-overview/CuesheetOverview';
import { useCuesheetPermissions } from '../useTablePermissions';

const live = { id: 'live', title: 'Session 1', timeStart: 11 * MILLIS_PER_HOUR, delay: 0 } as OntimeEvent;
const projectRundowns = {
  loaded: 'main',
  rundowns: [
    { id: 'main', title: 'Main Stage' },
    { id: 'backstage', title: 'Backstage Track' },
  ],
} as ProjectRundownsList;

function makeRundown(id: string, title: string, startHour: number): Rundown {
  const event = {
    type: SupportedEntry.Event,
    id: 'event',
    skip: false,
    timeStart: startHour * MILLIS_PER_HOUR,
    duration: MILLIS_PER_HOUR,
    dayOffset: 0,
  } as OntimeEvent;
  return { id, title, order: ['event'], flatOrder: ['event'], entries: { event }, revision: 1 };
}

let root: Root;
let container: HTMLElement;

async function render(rundownId: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  queryClient.setQueryData(PROJECT_RUNDOWNS, projectRundowns);
  queryClient.setQueryData(PROJECT_DATA, { title: 'Demo' });
  queryClient.setQueryData(getRundownQueryKey('main'), makeRundown('main', 'Main Stage', 11));
  queryClient.setQueryData(getRundownQueryKey('backstage'), makeRundown('backstage', 'Backstage Track', 9));

  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <RundownScopeProvider rundownId={rundownId}>
          <CuesheetOverview
            navElements={null}
            cuesheetMode={AppMode.Edit}
            setCuesheetMode={() => undefined}
            selectedRundownId={rundownId}
            loadedRundownId={projectRundowns.loaded}
            setSelectedRundownId={() => undefined}
            projectRundowns={projectRundowns.rundowns}
            optionsRef={null}
          />
        </RundownScopeProvider>
      </QueryClientProvider>,
    ),
  );
}

const permissions = {
  canChangeMode: true,
  canCreateEntries: true,
  canEditEntries: true,
  canFlag: true,
  canShare: false,
};

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useCuesheetPermissions.getState().setPermissions(permissions);
  runtimeStore.setState({
    ...runtimeStorePlaceholder,
    eventNow: live,
    timer: {
      ...runtimeStorePlaceholder.timer,
      // paused, or the progress would animate and the render never settles
      playback: Playback.Pause,
      phase: TimerPhase.Default,
      current: 20 * MILLIS_PER_MINUTE,
      expectedFinish: 12 * MILLIS_PER_HOUR,
    },
  });
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  runtimeStore.setState(runtimeStorePlaceholder);
  useCuesheetPermissions.setState(useCuesheetPermissions.getInitialState());
  vi.unstubAllGlobals();
});

it('shows the delayed start of the event which roll waits for', async () => {
  runtimeStore.setState({
    eventNow: { ...live, delay: 10 * MILLIS_PER_MINUTE },
    timer: { ...runtimeStore.getState().timer, playback: Playback.Roll, phase: TimerPhase.Pending, current: null },
  });
  await render('main');
  expect(container.textContent).toContain('Starts 11:10:00');
});

it('shows the name and the plan of another rundown, and apart from it what the loaded one plays', async () => {
  await render('backstage');
  const loadedRundown = container.querySelector('[data-testid="loaded-rundown"]')!;
  expect(loadedRundown.textContent).toContain('Main Stage, Session 1');

  const ownText = container.textContent.replace(loadedRundown.textContent, '');
  expect(ownText).toContain('Backstage Track');
  expect(ownText).toContain('Not loaded');
  expect(ownText).toContain('09:00:00');
  expect(ownText).toContain('10:00:00');
  expect(ownText).not.toContain('Main Stage');
});

it('has no Edit button or picker in a share which can only read', async () => {
  useCuesheetPermissions.getState().setPermissions({ ...permissions, canChangeMode: false });
  await render('main');
  expect(container.textContent).toContain('Main Stage');
  expect(container.querySelectorAll('button, [role="combobox"]')).toHaveLength(0);
});
