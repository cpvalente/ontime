import { TimerLifeCycle } from 'ontime-types';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addAutomation, addTrigger, editAutomation } from '../../../../../common/api/automation';
import RecipeEditor from '../RecipeEditor';

vi.mock('../../../../../common/api/automation', () => ({
  addAutomation: vi.fn(),
  addTrigger: vi.fn(),
  editAutomation: vi.fn(),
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

  it('creates the automation with its trigger, and retries without creating the automation twice', async () => {
    const automation = {
      title: 'QLab: GO',
      filterRule: 'all',
      filters: [],
      outputs: [{ type: 'osc', targetIP: '127.0.0.1', targetPort: 53000, address: '/go', args: '' }],
    };
    const onClose = vi.fn();
    vi.mocked(addAutomation).mockResolvedValue({ id: 'new', ...automation } as never);
    vi.mocked(addTrigger).mockRejectedValueOnce(new Error('Network down'));

    await act(async () => root.render(createElement(RecipeEditor, { onClose })));
    await act(async () => findButton('QLab').click());
    await act(async () => findButton('GO').click());

    await act(async () => findButton('Create').click());
    expect(onClose).not.toHaveBeenCalled();
    expect(document.body.textContent).toContain('Automation saved, but its trigger failed: Network down');

    await act(async () => findButton('Create').click());
    expect(addAutomation).toHaveBeenCalledTimes(1);
    expect(addAutomation).toHaveBeenCalledWith(automation);
    expect(editAutomation).toHaveBeenCalledWith('new', { id: 'new', ...automation });
    expect(addTrigger).toHaveBeenLastCalledWith({
      title: 'QLab: GO',
      trigger: TimerLifeCycle.onStart,
      automationId: 'new',
      skipOnResume: true,
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
