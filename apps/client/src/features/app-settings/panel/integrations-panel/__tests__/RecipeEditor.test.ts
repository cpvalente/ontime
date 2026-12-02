import { TimerLifeCycle } from 'ontime-types';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addAutomation } from '../../../../../common/api/automation';
import RecipeEditor from '../RecipeEditor';

vi.mock('../../../../../common/api/automation', () => ({
  addAutomation: vi.fn(),
}));

vi.mock('../../../../../common/hooks-query/useAutomationSettings', () => ({
  default: () => ({ refetch: vi.fn() }),
}));

vi.mock('../../../../../common/hooks-query/useCustomFields', () => ({
  default: () => ({ data: [] }),
}));

const findButton = (text: string) =>
  Array.from(document.querySelectorAll('button')).find((button) => button.textContent?.startsWith(text))!;

describe('RecipeEditor', () => {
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
    vi.clearAllMocks();
  });

  it('creates the automation with the recipe trigger in one request', async () => {
    const onClose = vi.fn();
    vi.mocked(addAutomation).mockResolvedValue({} as never);

    await act(async () => root.render(createElement(RecipeEditor, { onClose })));
    await act(async () => findButton('QLab').click());
    await act(async () => findButton('GO').click());
    await act(async () => findButton('Create').click());

    expect(addAutomation).toHaveBeenCalledExactlyOnceWith({
      title: 'QLab: GO',
      triggers: [{ cycle: TimerLifeCycle.onStart, skipOnResume: true }],
      filter: { type: 'local', filter: { rule: 'all', conditions: [] } },
      action: {
        type: 'local',
        outputs: [{ type: 'osc', targetIP: '127.0.0.1', targetPort: 53000, address: '/go', args: '' }],
      },
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
