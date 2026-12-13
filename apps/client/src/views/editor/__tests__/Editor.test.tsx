// @vitest-environment happy-dom
import { act, type PropsWithChildren, Suspense } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';

import Editor from '../Editor';
import { EditorLayoutMode } from '../useEditorLayout';

vi.mock('../../../features/rundown/RundownExport', () => ({
  default: ({ isSplit }: { isSplit?: boolean }) => <div data-testid='rundown' data-split={isSplit} />,
}));
vi.mock('../../../features/control/playback/TimerControlExport', () => ({
  default: () => <button data-testid='playback' />,
}));
vi.mock('../../../features/control/playback/tracking-playback-bar/TrackingPlaybackBar', () => ({
  default: () => <button data-testid='playback' />,
}));
vi.mock('../../../features/control/message/MessageControlExport', () => ({ default: () => null }));
vi.mock('../title-list/TitleList', () => ({ default: () => <div data-titles /> }));
vi.mock('../../../common/hooks-query/useProjectRundowns', () => ({
  useProjectRundowns: () => ({
    data: { loaded: 'main', rundowns: [{ id: 'main' }, { id: 'other' }] },
    status: 'success',
  }),
}));
vi.mock('../../../common/context/RundownScopeContext', () => ({
  RundownScopeProvider: ({ children, rundownId }: PropsWithChildren<{ rundownId: string | null }>) => (
    <div data-scope={rundownId ?? 'loaded'}>{children}</div>
  ),
  useActivateRundownScope: () => () => {},
}));

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render(layout: EditorLayoutMode, isSettingsOpen: boolean, search = '') {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={[`/editor?layout=${layout}${search}`]}>
        <Suspense>
          <Editor isSettingsOpen={isSettingsOpen} />
        </Suspense>
      </MemoryRouter>,
    ),
  );
}

describe.each(Object.values(EditorLayoutMode))('settings over the %s layout', (layout) => {
  it('hides the whole editor, playback included, while the settings are open', async () => {
    await render(layout, true);
    const panels = container.querySelector('#panels');
    const rendered = [...container.querySelectorAll('[data-testid]')];
    expect(rendered.length).toBeGreaterThan(0);
    expect(rendered.every((element) => panels?.contains(element))).toBe(true);
    expect(panels?.hasAttribute('inert')).toBe(true);
    expect(panels?.className).toMatch(/hidden/);

    await render(layout, false);
    expect(panels?.hasAttribute('inert')).toBe(false);
    expect(panels?.className).not.toMatch(/hidden/);
  });
});

describe('split editor', () => {
  it('shows the chosen rundown beside the loaded one in planning', async () => {
    await render(EditorLayoutMode.PLANNING, false, '&split=other');
    const rundowns = [...container.querySelectorAll('[data-testid="rundown"]')];
    expect(
      rundowns.map(
        (rundown) => rundown.closest('[data-scope]:not([data-scope="loaded"])')?.getAttribute('data-scope') ?? 'loaded',
      ),
    ).toEqual(['loaded', 'other']);
    expect(rundowns.map((rundown) => rundown.getAttribute('data-split'))).toEqual(['true', 'true']);
    expect(container.querySelector('[data-scope="other"] [data-titles]')).toBeNull();
    expect(container.querySelector('[data-titles]')).not.toBeNull();
  });

  it('shows no split for a rundown which is gone', async () => {
    await render(EditorLayoutMode.PLANNING, false, '&split=deleted');
    expect(container.querySelectorAll('[data-testid="rundown"]')).toHaveLength(1);
  });

  it('keeps a single rundown in the other layouts', async () => {
    await render(EditorLayoutMode.CONTROL, false, '&split=other');
    expect(container.querySelectorAll('[data-testid="rundown"]')).toHaveLength(1);
    expect(container.querySelector('[data-scope="other"]')).toBeNull();
  });
});
