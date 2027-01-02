import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import axios from 'axios';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AUTOMATION, CUSTOM_FIELDS } from '../../../../../common/api/constants';
import { automationPlaceholderSettings } from '../../../../../common/models/AutomationSettings';
import AutomationForm from '../AutomationForm';

describe('AutomationForm output tests', () => {
  let root: Root;
  let container: HTMLDivElement;
  let queryClient: QueryClient;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
    queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData(AUTOMATION, automationPlaceholderSettings);
    queryClient.setQueryData(CUSTOM_FIELDS, []);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    queryClient.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps an edited output busy until its test finishes, then only shows feedback for the tested input', async () => {
    const pending = Promise.withResolvers<void>();
    const post = vi.spyOn(axios, 'post').mockReturnValueOnce(pending.promise).mockResolvedValueOnce({});
    await act(async () => {
      root.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(AutomationForm, {
            automation: {
              title: 'HTTP output',
              triggers: [],
              filter: { rule: 'all', conditions: [] },
              outputs: [{ type: 'http', url: 'http://localhost/first' }],
            },
            onClose: vi.fn(),
          }),
        ),
      );
    });
    const testButton = Array.from(document.querySelectorAll('button')).find((button) => button.textContent === 'Test')!;
    const urlInput = document.querySelector<HTMLInputElement>('input[name="outputs.0.url"]')!;
    await act(async () => testButton.click());
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
        urlInput,
        'http://localhost/second',
      );
      urlInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(urlInput.value).toBe('http://localhost/second');
    expect(testButton.disabled).toBe(true);
    await act(async () => testButton.click());
    expect(post).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve());
    expect(testButton.disabled).toBe(false);
    expect(document.body.textContent).not.toContain('Request sent');

    await act(async () => testButton.click());
    expect(post).toHaveBeenLastCalledWith(expect.any(String), { type: 'http', url: 'http://localhost/second' });
    expect(document.body.textContent).toContain('Request sent');
  });
});
