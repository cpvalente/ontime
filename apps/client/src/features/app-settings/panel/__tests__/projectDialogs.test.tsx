// @vitest-environment happy-dom
import { QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { type Automation, TimerLifeCycle } from 'ontime-types';
import { type ReactNode, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { CUSTOM_FIELDS } from '../../../../common/api/constants';
import { ontimeQueryClient } from '../../../../common/queryClient';
import TriggerForm from '../integrations-panel/TriggerForm';
import CustomFieldForm from '../rundown-panel/composite/CustomFieldForm';
import RundownRenameForm from '../rundown-panel/composite/RundownRenameForm';
import URLPresetForm from '../sharing-panel/composite/URLPresetForm';

const onClose = vi.fn();
let root: Root;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.spyOn(axios, 'get').mockReturnValue(new Promise(() => {}));
  ontimeQueryClient.setQueryData(CUSTOM_FIELDS, []);
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
  ontimeQueryClient.clear();
  onClose.mockReset();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const render = (children: ReactNode) =>
  act(async () => root.render(<QueryClientProvider client={ontimeQueryClient}>{children}</QueryClientProvider>));

const getInput = (name: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
const getSave = () => [...document.querySelectorAll('button')].find((button) => button.textContent === 'Save')!;

async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const submit = () =>
  act(async () =>
    document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })),
  );

const automation: Automation = { id: 'one', title: 'Saved', filterRule: 'all', filters: [], outputs: [] };
const trigger = { id: 'one', title: 'Saved', trigger: TimerLifeCycle.onStart, automationId: 'one' };

const triggerForm = (
  <TriggerForm automations={{ one: automation }} trigger={trigger} onCancel={onClose} postSubmit={vi.fn()} />
);

it.each([
  { name: 'trigger', form: triggerForm, field: 'title', value: 'Edited' },
  {
    name: 'custom field',
    form: (
      <CustomFieldForm onSubmit={() => Promise.reject(new Error('Offline'))} onCancel={onClose} initialLabel='Saved' />
    ),
    field: 'label',
    value: 'Edited',
  },
  { name: 'URL preset', form: <URLPresetForm onClose={onClose} />, field: 'alias', value: 'edited' },
  {
    name: 'rundown title',
    form: (
      <RundownRenameForm
        onSubmit={() => Promise.reject(new Error('Offline'))}
        onCancel={onClose}
        initialTitle='Saved'
      />
    ),
    field: 'title',
    value: 'Edited',
  },
])('can save the $name form again after a failed save', async ({ form, field, value }) => {
  vi.spyOn(axios, 'put').mockRejectedValue(new Error('Offline'));
  vi.spyOn(axios, 'post').mockRejectedValue(new Error('Offline'));
  await render(form);
  await type(getInput(field), value);
  expect(getSave().disabled).toBe(false);

  await submit();

  expect(document.body.textContent).toContain('Offline');
  expect(getSave().disabled).toBe(false);
});
