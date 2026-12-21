// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import LegacyProjectsHint, { legacyProjectsDocsUrl } from '../LegacyProjectsHint';

let container: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.createElement('div');
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('says the v4 projects are untouched and links to the docs on bringing them in', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null);
  await act(async () => root.render(<LegacyProjectsHint />));

  expect(container.textContent).toContain('Coming from Ontime v4? Your projects are untouched.');
  const link = container.querySelector('a');
  expect(link?.textContent).toBe('Bring them into v5');
  await act(async () => link?.click());

  expect(open).toHaveBeenCalledWith(legacyProjectsDocsUrl);
});
