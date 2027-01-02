// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OntimeView, type URLPreset } from 'ontime-types';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';

import { APP_SETTINGS, TRANSLATION } from '../common/api/constants';
import { PresetContext } from '../common/context/PresetContext';
import { ontimePlaceholderSettings } from '../common/models/OntimeSettings';
import { TranslationProvider, useTranslation } from './TranslationProvider';

// other test files may have loaded these modules with or without mocks, see isolate in the vite config
vi.hoisted(() => vi.resetModules());

const Now = () => useTranslation().getLocalizedString('common.now');

function render(url: string, presetSearch?: string) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(APP_SETTINGS, { ...ontimePlaceholderSettings, language: 'de' });
  queryClient.setQueryData(TRANSLATION, { 'common.now': 'Nu nu' });
  const preset: URLPreset | undefined =
    presetSearch === undefined
      ? undefined
      : { alias: 'lobby', target: OntimeView.Timer, search: presetSearch, enabled: true, displayInNav: false };
  return renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[url]}>
        <PresetContext value={preset}>
          <TranslationProvider>
            <Now />
          </TranslationProvider>
        </PresetContext>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it.each([
  ['the project', '/timer', undefined, 'Jetzt'],
  ['the URL before the project', '/timer?lang=nl', undefined, 'Nu'],
  ['a preset before the URL', '/preset/lobby?lang=nl', 'lang=pt', 'Agora'],
  ['the project when the URL has a language Ontime does not know', '/timer?lang=german', undefined, 'Jetzt'],
  ['the custom language of the project', '/timer?lang=custom', undefined, 'Nu nu'],
])('uses the language of %s', (_case, url, presetSearch, text) => {
  expect(render(url, presetSearch)).toBe(text);
});
