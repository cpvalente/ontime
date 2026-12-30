// @vitest-environment happy-dom
import { QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { obfuscate } from 'ontime-utils';
import { act, type ComponentType } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  APP_SERVER_PORT,
  APP_SETTINGS,
  AUTOMATION,
  CUSTOM_FIELDS,
  PROJECT_DATA,
  TELEPROMPTER_SETTINGS,
  VIEW_SETTINGS,
} from '../../../../common/api/constants';
import { automationPlaceholderSettings } from '../../../../common/models/AutomationSettings';
import { ontimePlaceholderSettings } from '../../../../common/models/OntimeSettings';
import { projectDataPlaceholder } from '../../../../common/models/ProjectData';
import { viewsSettingsPlaceholder } from '../../../../common/models/ViewSettings.type';
import { ontimeQueryClient } from '../../../../common/queryClient';
import IntegrationsPanel from '../integrations-panel/IntegrationsPanel';
import ProjectData from '../project-panel/ProjectData';
import AuxTimerSettings from '../rundown-panel/AuxTimerSettings';
import RundownDefaultSettings from '../rundown-panel/RundownDefaultSettings';
import ServerPortSettings from '../server-panel/ServerPortSettings';
import AccessSettings from '../sharing-panel/AccessSettings';
import TeleprompterSettings from '../views-panel/TeleprompterSettings';
import ViewSettings from '../views-panel/ViewSettings';

vi.mock('../integrations-panel/McpSection', () => ({ default: () => null }));

let root: Root;
let container: HTMLDivElement;

/** answers as the server does: with everything it has, texts trimmed and pins obfuscated */
const answer = (stored: object, body: object) => {
  const sent = JSON.parse(JSON.stringify(body), (_key, value) => (typeof value === 'string' ? value.trim() : value));
  if (sent.editorKey) sent.editorKey = obfuscate(sent.editorKey);
  return { data: { ...stored, ...sent } };
};

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(axios, 'get').mockReturnValue(new Promise(() => {}));
  vi.spyOn(axios, 'patch').mockImplementation(async (_url, body) => answer(ontimePlaceholderSettings, body as object));
  vi.spyOn(axios, 'post').mockImplementation(async (url, body) =>
    answer(url.includes('automation') ? automationPlaceholderSettings : {}, body as object),
  );
  // the update hooks write to the query client of the app
  ontimeQueryClient.setQueryData(APP_SETTINGS, ontimePlaceholderSettings);
  ontimeQueryClient.setQueryData(VIEW_SETTINGS, viewsSettingsPlaceholder);
  ontimeQueryClient.setQueryData(TELEPROMPTER_SETTINGS, { script: 'note', charsPerLine: 30, heading: 'title' });
  ontimeQueryClient.setQueryData(CUSTOM_FIELDS, []);
  ontimeQueryClient.setQueryData(AUTOMATION, automationPlaceholderSettings);
  ontimeQueryClient.setQueryData(PROJECT_DATA, {
    ...projectDataPlaceholder,
    title: 'Saved title',
    custom: [{ title: 'Saved row', value: 'text', url: '' }],
  });
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  ontimeQueryClient.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** query observers are told of new data in a task of its own */
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve)));

async function renderForm(Form: ComponentType) {
  await act(async () => {
    root.render(
      <QueryClientProvider client={ontimeQueryClient}>
        <MemoryRouter>
          <Form />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  });
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(getButton('Save')).toBeDefined();
  });
}

const getButton = (text: string) =>
  Array.from(container.querySelectorAll('button')).find((button) => button.textContent === text)!;
const getInput = (name: string) => container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const getSwitch = () => container.querySelector<HTMLElement>('[role="switch"]')!;
const getPending = () => container.querySelectorAll('[class*="pending"]');

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function save() {
  await act(async () =>
    container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );
  await settle();
}

describe('saving settings', () => {
  it.each([
    { name: 'project data', Form: ProjectData, field: 'title', value: 'Edited ', saved: 'Edited' },
    { name: 'a custom data row', Form: ProjectData, field: 'custom.0.title', value: 'Edited', saved: 'Edited' },
    { name: 'access', Form: AccessSettings, field: 'editorKey', value: '1234', saved: '1234' },
    { name: 'aux timers', Form: AuxTimerSettings, field: 'auxTimerNames.0', value: 'Edited', saved: 'Edited' },
    { name: 'teleprompter', Form: TeleprompterSettings, field: 'charsPerLine', value: '35', saved: '35' },
  ])('leaves nothing pending in $name', async ({ Form, field, value, saved }) => {
    await renderForm(Form);
    await type(getInput(field), value);
    expect(getPending().length).toBeGreaterThan(0);

    await save();

    expect(getInput(field).value).toBe(saved);
    expect(getPending()).toHaveLength(0);
    expect(getButton('Save').disabled).toBe(true);
  });

  it.each([
    { name: 'view settings', Form: ViewSettings },
    { name: 'rundown defaults', Form: RundownDefaultSettings },
    { name: 'automation settings', Form: IntegrationsPanel },
  ])('leaves nothing pending in $name', async ({ Form }) => {
    await renderForm(Form);
    const before = getSwitch().getAttribute('aria-checked');
    await act(async () => getSwitch().click());
    expect(getPending().length).toBeGreaterThan(0);

    await save();

    expect(getSwitch().getAttribute('aria-checked')).not.toBe(before);
    expect(getPending()).toHaveLength(0);
    expect(getButton('Save').disabled).toBe(true);
  });

  it('leaves nothing pending in a second port change before a restart', async () => {
    ontimeQueryClient.setQueryData(APP_SERVER_PORT, { port: 4001, pendingRestart: true });
    vi.mocked(axios.post).mockResolvedValue({ data: { port: 4001, pendingRestart: true } });
    await renderForm(ServerPortSettings);
    await type(getInput('serverPort'), '4002');
    expect(getPending()).toHaveLength(1);

    await save();

    expect(getPending()).toHaveLength(0);
    expect(getButton('Save').disabled).toBe(true);
  });

  it('reverts to what was last saved, before the new settings are fetched', async () => {
    await renderForm(IntegrationsPanel);
    const before = getSwitch().getAttribute('aria-checked');
    await act(async () => getSwitch().click());
    await save();
    await act(async () => getSwitch().click());
    expect(getSwitch().getAttribute('aria-checked')).toBe(before);

    await act(async () => getButton('Revert to saved').click());

    expect(getSwitch().getAttribute('aria-checked')).not.toBe(before);
    expect(getPending()).toHaveLength(0);
  });

  it('follows changes made elsewhere to a field which was saved here', async () => {
    await renderForm(AuxTimerSettings);
    await type(getInput('auxTimerNames.0'), 'Edited');
    await save();

    ontimeQueryClient.setQueryData(APP_SETTINGS, { ...ontimePlaceholderSettings, auxTimerNames: ['Other', '', ''] });
    await settle();

    expect(getInput('auxTimerNames.0').value).toBe('Other');
  });

  it('can save again after a failed save, also when other settings change meanwhile', async () => {
    vi.mocked(axios.patch).mockRejectedValue(new Error('Offline'));
    await renderForm(AuxTimerSettings);
    await type(getInput('auxTimerNames.0'), 'Edited');
    await save();

    ontimeQueryClient.setQueryData(APP_SETTINGS, { ...ontimePlaceholderSettings, auxTimerNames: ['', 'Other', ''] });
    await settle();

    expect(container.textContent).toContain('Offline');
    expect(getInput('auxTimerNames.0').value).toBe('Edited');
    expect(getButton('Save').disabled).toBe(false);
  });

  it('keeps what is typed while saving', async () => {
    let respond = () => {};
    vi.mocked(axios.post).mockImplementation(
      (_url, body) => new Promise((resolve) => (respond = () => resolve(answer({}, body as object)))),
    );
    await renderForm(ProjectData);
    await type(getInput('title'), 'Edited');
    await save();
    await type(getInput('title'), 'Edited again');
    await act(async () => respond());
    await settle();

    expect(getInput('title').value).toBe('Edited again');
    expect(getPending()).toHaveLength(1);
    expect(getButton('Save').disabled).toBe(false);
  });
});

it('leaves nothing pending when the saved OSC port is typed back', async () => {
  await renderForm(IntegrationsPanel);
  const saved = getInput('oscPortIn').value;
  await type(getInput('oscPortIn'), '9123');
  expect(getPending()).toHaveLength(1);

  await type(getInput('oscPortIn'), saved);

  expect(getPending()).toHaveLength(0);
  expect(getButton('Save').disabled).toBe(true);
});

it('shows the automation settings which arrive after the form', async () => {
  ontimeQueryClient.removeQueries({ queryKey: AUTOMATION });
  await renderForm(IntegrationsPanel);

  ontimeQueryClient.setQueryData(AUTOMATION, { ...automationPlaceholderSettings, oscPortIn: 9123 });
  await settle();

  expect(getInput('oscPortIn').value).toBe('9123');
});
