// @vitest-environment happy-dom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  getCSSContents,
  getUserTranslation,
  postCSSContents,
  postUserTranslation,
} from '../../../../../common/api/assets';
import { PROJECT_LIST, TRANSLATION } from '../../../../../common/api/constants';
import { deleteCustomView, uploadCustomView } from '../../../../../common/api/customViews';
import { TranslationProvider } from '../../../../../translation/TranslationProvider';
import CustomTranslationModal from '../composite/CustomTranslationModal';
import StyleEditorModal from '../composite/StyleEditorModal';
import CustomViewForm from '../CustomViewForm';
import CustomViewsList from '../CustomViewsList';
import ViewSettings from '../ViewSettings';

// as the queries do, the hooks answer with the same object until the data changes
const { settings, viewSettings } = vi.hoisted(() => ({
  settings: { language: 'en', timeFormat: '24' },
  viewSettings: { overrideStyles: true },
}));

// other test files may have loaded these modules with or without mocks, see isolate in the vite config
vi.hoisted(() => vi.resetModules());

vi.mock('../../../../../common/api/assets', () => ({
  getCSSContents: vi.fn(),
  getCSSExample: vi.fn(),
  getUserTranslation: vi.fn(),
  postCSSContents: vi.fn(),
  postUserTranslation: vi.fn(),
}));
vi.mock('../../../../../common/api/customViews', () => ({
  deleteCustomView: vi.fn(),
  downloadCustomView: vi.fn(),
  uploadCustomView: vi.fn(),
}));
vi.mock('../../../../../common/api/projects', () => ({ getProjects: vi.fn() }));
vi.mock('../../../../../common/hooks-query/useViewSettings', () => ({
  default: () => ({ data: viewSettings, status: 'success' }),
  useUpdateViewSettings: () => ({ updateViewSettings: vi.fn() }),
}));
vi.mock('../../../../../common/hooks-query/useSettings', () => ({
  default: () => ({ data: settings, status: 'success' }),
  useUpdateSettings: () => ({ updateSettings: vi.fn() }),
}));
vi.mock('../composite/CodeEditor', () => ({
  default: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => (
    <textarea value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}));

const warning = 'Another project was loaded, so these changes cannot be saved here';
let queryClient: QueryClient;
let root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.clearAllMocks();
  queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
  queryClient.setQueryData(PROJECT_LIST, { files: [], loadedProjectId: 'first', skipped: 0 });
  const container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

/** query observers are told of new data in a task of its own */
const receive = (setData: () => void) =>
  act(async () => {
    setData();
    await new Promise((resolve) => setTimeout(resolve));
  });

const render = (children: ReactNode) =>
  act(async () => root.render(<QueryClientProvider client={queryClient}>{children}</QueryClientProvider>));

const loadAnotherProject = () =>
  receive(() => queryClient.setQueryData(PROJECT_LIST, { files: [], loadedProjectId: 'second', skipped: 0 }));

function getButton(text: string): HTMLButtonElement {
  const button = [...document.querySelectorAll('button')].find((element) => element.textContent?.trim() === text);
  if (!button) throw new Error(`No button "${text}"`);
  return button;
}

async function type(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    element.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('the CSS editor when another project is loaded', () => {
  const editor = () => document.querySelector('textarea') as HTMLTextAreaElement;

  it('closes without edits', async () => {
    vi.mocked(getCSSContents).mockResolvedValue('body {}');
    const onClose = vi.fn();
    await render(<StyleEditorModal isOpen onClose={onClose} />);
    await vi.waitFor(() => expect(editor().value).toBe('body {}'));

    await loadAnotherProject();

    expect(onClose).toHaveBeenCalledOnce();
  });

  it('keeps edits on screen, and does not save them', async () => {
    vi.mocked(getCSSContents).mockResolvedValue('body {}');
    const onClose = vi.fn();
    await render(<StyleEditorModal isOpen onClose={onClose} />);
    await vi.waitFor(() => expect(editor().value).toBe('body {}'));
    await type(editor(), 'body { color: red }');
    expect(getButton('Save changes').disabled).toBe(false);

    await loadAnotherProject();

    expect(onClose).not.toHaveBeenCalled();
    expect(editor().value).toBe('body { color: red }');
    expect(document.body.textContent).toContain(warning);
    expect(getButton('Save changes').disabled).toBe(true);
    expect(postCSSContents).not.toHaveBeenCalled();
  });
});

describe('the CSS editor', () => {
  it('takes no edits before the saved CSS is shown', async () => {
    let respond = (_css: string) => {};
    vi.mocked(getCSSContents).mockReturnValue(new Promise((resolve) => (respond = resolve)));
    await render(<StyleEditorModal isOpen onClose={vi.fn()} />);
    expect(document.querySelector('textarea')).toBeNull();

    await act(async () => respond('body {}'));

    await vi.waitFor(() => expect(document.querySelector('textarea')?.value).toBe('body {}'));
  });
});

describe('the translation editor when another project is loaded', () => {
  const editor = () => document.querySelector('textarea') as HTMLTextAreaElement;
  const renderEditor = (isOpen: boolean, onClose: () => void) =>
    render(<CustomTranslationModal isOpen={isOpen} onClose={onClose} />);

  it.each(['before', 'after'])(
    'keeps edits on screen when the next translations arrive %s the project, and drops them once closed',
    async (order) => {
      vi.mocked(getUserTranslation).mockResolvedValue({ 'common.now': 'first project' });
      const onClose = vi.fn();
      await renderEditor(true, onClose);
      await vi.waitFor(() => expect(editor().value).toContain('first project'));
      await type(editor(), 'edited');

      const receiveTranslations = () =>
        receive(() => queryClient.setQueryData(TRANSLATION, { 'common.now': 'second project' }));
      if (order === 'before') await receiveTranslations();
      await loadAnotherProject();
      if (order === 'after') await receiveTranslations();

      expect(onClose).not.toHaveBeenCalled();
      expect(editor().value).toBe('edited');
      expect(document.body.textContent).toContain(warning);
      expect(getButton('Save changes').disabled).toBe(true);
      expect(postUserTranslation).not.toHaveBeenCalled();

      await act(async () => getButton('Cancel').click());
      await act(async () => getButton('Discard changes').click());
      expect(onClose).toHaveBeenCalledOnce();
      expect(editor().value).toContain('second project');
      expect(document.body.textContent).not.toContain(warning);
    },
  );
});

describe('the translation editor', () => {
  const editor = () => document.querySelector('textarea') as HTMLTextAreaElement;

  beforeEach(async () => {
    vi.mocked(getUserTranslation).mockResolvedValue({ 'common.now': 'Nu' });
    await render(<CustomTranslationModal isOpen onClose={vi.fn()} />);
    await vi.waitFor(() => expect(editor().value).toContain('Nu'));
  });

  it('shows all the texts, and only saves those which are not in English', async () => {
    const texts = JSON.parse(editor().value);
    expect(texts['common.next']).toBe('Next');

    await type(editor(), JSON.stringify({ ...texts, 'countdown.save': 'Spara' }));
    await act(async () => getButton('Save changes').click());

    expect(postUserTranslation).toHaveBeenCalledWith({ 'common.now': 'Nu', 'countdown.save': 'Spara' });
  });

  it.each([
    ['{ "common.now": ', 'The JSON is not complete'],
    ['[]', 'Keep the texts between { and }'],
    ['{ "common.nwo": "Nu" }', 'no text called "common.nwo"'],
  ])('does not send %s, and says what to fix', async (draft, message) => {
    await type(editor(), draft);
    await act(async () => getButton('Save changes').click());
    expect(postUserTranslation).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain(message);
  });
});

describe('the view settings when another project is loaded', () => {
  it('drops the changes made for the previous project', async () => {
    await render(
      <MemoryRouter>
        <TranslationProvider>
          <ViewSettings />
        </TranslationProvider>
      </MemoryRouter>,
    );
    await act(async () => (document.querySelector('[role="switch"]') as HTMLElement).click());
    expect(getButton('Save').disabled).toBe(false);

    await loadAnotherProject();

    expect(document.querySelector('[role="switch"]')?.getAttribute('aria-checked')).toBe('true');
    expect(getButton('Save').disabled).toBe(true);
  });
});

describe('custom views', () => {
  it('names the view a delete is about, and asks again after another project is loaded', async () => {
    await render(
      <CustomViewsList views={[{ slug: 'clock' }]} onOpenUpload={vi.fn()} onMutate={vi.fn()} onError={vi.fn()} />,
    );
    await act(async () => (document.querySelector('[aria-label="Delete clock"]') as HTMLButtonElement).click());
    expect(document.body.textContent).toContain('Delete clock? This cannot be undone.');

    await loadAnotherProject();

    await vi.waitFor(() => expect(document.body.textContent).not.toContain('This cannot be undone'));
    expect(deleteCustomView).not.toHaveBeenCalled();
  });

  it('says that an upload replaces a view, and closes when another project is loaded', async () => {
    const onClose = vi.fn();
    await render(<CustomViewForm takenSlugs={['clock']} onComplete={vi.fn()} onRefresh={vi.fn()} onClose={onClose} />);
    const name = document.querySelector('[aria-label="Custom view name"]') as HTMLInputElement;

    await type(name, 'clock-2');
    expect(document.body.textContent).not.toContain('already exists');
    await type(name, 'Clock');
    expect(document.body.textContent).toContain('“clock” already exists. Uploading replaces it.');
    expect(getButton('Replace view')).toBeTruthy();

    await loadAnotherProject();

    expect(onClose).toHaveBeenCalledOnce();
    expect(uploadCustomView).not.toHaveBeenCalled();
  });

  it('only replaces a view the user was told about, and asks for the list again when the name was taken since', async () => {
    vi.mocked(uploadCustomView).mockRejectedValue(new Error('Custom view "clock" already exists'));
    const onRefresh = vi.fn();
    const form = (takenSlugs: string[]) => (
      <CustomViewForm takenSlugs={takenSlugs} onComplete={vi.fn()} onRefresh={onRefresh} onClose={vi.fn()} />
    );
    await render(form([]));
    await type(document.querySelector('[aria-label="Custom view name"]') as HTMLInputElement, 'clock');
    const file = new File(['<html></html>'], 'index.html', { type: 'text/html' });
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await act(async () => {
      Object.defineProperty(fileInput, 'files', { value: [file] });
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    await act(async () => getButton('Upload view').click());
    expect(uploadCustomView).toHaveBeenLastCalledWith('clock', file, false);
    expect(onRefresh).toHaveBeenCalledOnce();

    await render(form(['clock']));
    await act(async () => getButton('Replace view').click());
    expect(uploadCustomView).toHaveBeenLastCalledWith('clock', file, true);
  });
});
