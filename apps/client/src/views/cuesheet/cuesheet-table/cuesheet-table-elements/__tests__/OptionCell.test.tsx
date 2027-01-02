// @vitest-environment happy-dom
import type { CustomField } from 'ontime-types';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import OptionCell from '../OptionCell';

const field: Extract<CustomField, { type: 'option' }> = {
  key: 'Status',
  label: 'Status',
  type: 'option',
  colour: '#ff0000',
  options: [
    { label: 'Missing', colour: '#ff0000' },
    { label: 'Received', colour: '' },
  ],
};

let root: Root;
let container: HTMLDivElement;
const handleUpdate = vi.fn();

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  await act(async () => root.render(<OptionCell field={field} value='Missing' handleUpdate={handleUpdate} />));
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  handleUpdate.mockReset();
  vi.unstubAllGlobals();
});

it('keeps its value when typing on it while closed', async () => {
  const trigger = container.querySelector<HTMLElement>('[role="combobox"]');
  // the options are mounted shortly after the focus
  await act(async () => {
    trigger?.focus();
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
  await act(async () => trigger?.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true })));
  expect(handleUpdate).not.toHaveBeenCalled();
});
