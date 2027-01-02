// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { type Location, MemoryRouter, useLocation } from 'react-router';

import { useSavedViewParams } from '../../stores/savedViewParams';
import { useNavigateToView } from '../useNavigateToView';

let root: Root;
let navigateToView: ReturnType<typeof useNavigateToView>;
let location: Location;

function Harness() {
  navigateToView = useNavigateToView();
  location = useLocation();
  return null;
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.createElement('div'));
});

afterEach(async () => {
  await act(async () => root.unmount());
  useSavedViewParams.getState().clearAll();
  vi.unstubAllGlobals();
});

it('closes the settings and stays in Edit when picking the editor in the editor', async () => {
  await act(async () =>
    root.render(
      <MemoryRouter initialEntries={['/editor?mode=edit&settings=project']}>
        <Harness />
      </MemoryRouter>,
    ),
  );

  await act(async () => navigateToView('editor'));

  expect(location).toMatchObject({ pathname: '/editor', search: '?mode=edit' });
});
