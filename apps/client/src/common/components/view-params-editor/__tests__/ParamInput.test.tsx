// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useSearchParams } from 'react-router';

import ParamInput from '../ParamInput';
import type { ParamField } from '../viewParams.types';

const base = { title: 'Field', description: '' };
const speed: ParamField = { ...base, id: 'speed', type: 'number', defaultValue: 10 };
const subscribe: ParamField = {
  ...base,
  id: 'subscribe',
  type: 'multi-option',
  values: [
    { value: 'light', label: 'Light', colour: '' },
    { value: 'sound', label: 'Sound', colour: '' },
  ],
};

let container: HTMLDivElement;
let root: Root;
let navigate: (search: string) => void;

function Harness({ field }: { field: ParamField }) {
  const [, setSearchParams] = useSearchParams();
  navigate = setSearchParams;
  return <ParamInput paramField={field} />;
}

const render = (field: ParamField, search = '') =>
  act(async () =>
    root.render(
      <MemoryRouter initialEntries={[`/timer${search}`]}>
        <Harness field={field} />
      </MemoryRouter>,
    ),
  );

const getField = (name: string) => container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;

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

it('shows the number of a preset which is recalled', async () => {
  await render(speed, '?speed=20');
  await act(async () => navigate('speed=40'));
  expect(getField('speed').value).toBe('40');
});

it('keeps the chosen options when the editor renders again', async () => {
  await render(subscribe, '?subscribe=light');
  const sound = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')[1];
  await act(async () => sound.click());
  expect(getField('subscribe').value).toBe('light,sound');

  await render(subscribe);
  expect(getField('subscribe').value).toBe('light,sound');

  await act(async () => navigate('subscribe=sound'));
  expect(getField('subscribe').value).toBe('sound');
});
