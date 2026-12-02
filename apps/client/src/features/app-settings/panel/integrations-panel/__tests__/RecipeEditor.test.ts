import { TimerLifeCycle } from 'ontime-types';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addAutomation, editAutomation } from '../../../../../common/api/automation';
import { findRecipe } from '../automationRecipes';
import RecipeEditor from '../RecipeEditor';

vi.mock('../../../../../common/api/automation', () => ({
  addAutomation: vi.fn(),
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

  it('creates the automation with the recipe trigger in one request', async () => {
    const onClose = vi.fn();
    vi.mocked(addAutomation).mockResolvedValue({} as never);

    await act(async () => root.render(createElement(RecipeEditor, { onConvert: vi.fn(), onClose })));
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
      recipe: { id: 'qlab-go', values: { host: '127.0.0.1', port: '53000' } },
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe('editing an automation made from a recipe', () => {
    const automation = {
      id: 'existing',
      title: 'Lights',
      triggers: [{ cycle: TimerLifeCycle.onStop }],
      filter: { type: 'local' as const, filter: { rule: 'all' as const, conditions: [] } },
      action: { type: 'local' as const, outputs: [] },
      recipe: { id: 'qlab-go', values: { host: '10.0.0.5', port: '53000', retired: 'from an older recipe' } },
    };
    const render = (props: { onConvert?: () => void; onClose?: () => void }) =>
      act(async () =>
        root.render(
          createElement(RecipeEditor, {
            editing: { automation, recipe: findRecipe('qlab-go')! },
            onConvert: props.onConvert ?? vi.fn(),
            onClose: props.onClose ?? vi.fn(),
          }),
        ),
      );
    const rebuilt = {
      title: 'Lights',
      triggers: [{ cycle: TimerLifeCycle.onStop }],
      filter: { type: 'local', filter: { rule: 'all', conditions: [] } },
      action: {
        type: 'local',
        outputs: [{ type: 'osc', targetIP: '10.0.0.5', targetPort: 53000, address: '/go', args: '' }],
      },
    };

    it('saves the values of the fields the recipe has now, keeping the triggers it has', async () => {
      const onClose = vi.fn();
      await render({ onClose });
      expect(document.body.textContent).not.toContain('Run on');

      await act(async () => findButton('Save').click());
      expect(editAutomation).toHaveBeenCalledWith('existing', {
        id: 'existing',
        ...rebuilt,
        recipe: { id: 'qlab-go', values: { host: '10.0.0.5', port: '53000' } },
      });
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('warns that a deprecated recipe has been replaced', async () => {
      await act(async () =>
        root.render(
          createElement(RecipeEditor, {
            editing: { automation, recipe: { ...findRecipe('qlab-go')!, deprecated: true } },
            onConvert: vi.fn(),
            onClose: vi.fn(),
          }),
        ),
      );
      expect(document.body.textContent).toContain('This recipe has been replaced.');
    });

    it('converts to a regular automation by saving it without its recipe', async () => {
      const onConvert = vi.fn();
      vi.mocked(editAutomation).mockResolvedValue({ id: 'existing', ...rebuilt } as never);
      await render({ onConvert });

      await act(async () => findButton('Convert to regular automation').click());
      expect(editAutomation).toHaveBeenCalledWith('existing', { id: 'existing', ...rebuilt });
      expect(onConvert).toHaveBeenCalledWith({ id: 'existing', ...rebuilt });
    });
  });
});
