// @vitest-environment happy-dom
import { act, useSyncExternalStore } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import FinderPlacement from '../FinderPlacement';

vi.mock('../../../../views/editor/finder/Finder', () => ({ default: () => <div data-testid='finder' /> }));
vi.mock('../../../../common/context/RundownScopeContext', () => ({ useIsActiveRundownScope: () => true }));
vi.mock('../../../app-settings/useAppSettingsNavigation', () => ({
  default: () => ({ isOpen: useSyncExternalStore(settings.subscribe, () => settings.isOpen) }),
}));

const settings = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  return {
    isOpen: false,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(isOpen: boolean) {
      this.isOpen = isOpen;
      listeners.forEach((listener) => listener());
    },
  };
});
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

async function renderAndPressFind() {
  await act(async () => root.render(<FinderPlacement />));
  await act(async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', ctrlKey: true, bubbles: true }));
  });
  return container.querySelector('[data-testid="finder"]');
}

it('opens the finder on mod + f', async () => {
  settings.isOpen = false;
  expect(await renderAndPressFind()).not.toBeNull();
});

it('keeps the finder closed behind the settings', async () => {
  settings.isOpen = true;
  expect(await renderAndPressFind()).toBeNull();
});

it('hides an open finder while the settings are open and shows it again after', async () => {
  settings.isOpen = false;
  expect(await renderAndPressFind()).not.toBeNull();

  await act(async () => settings.set(true));
  expect(container.querySelector('[data-testid="finder"]')).toBeNull();

  await act(async () => settings.set(false));
  expect(container.querySelector('[data-testid="finder"]')).not.toBeNull();
});
