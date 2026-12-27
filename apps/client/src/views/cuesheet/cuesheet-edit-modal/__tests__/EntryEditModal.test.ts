// @vitest-environment happy-dom
import { type Context, act, createContext, createElement, useContext } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import EntryEditModal from '../EntryEditModal';
import { useEditModal } from '../useEditModal';

type Scope = { rundownId: string; scopeId: string };
const TestScope = vi.hoisted(() => ({ context: null as unknown as Context<Scope> }));

vi.mock('../../../../common/context/RundownScopeContext', () => ({
  useRundownScope: () => useContext(TestScope.context),
}));
vi.mock('../../../../common/hooks-query/useRundown', () => ({
  default: () => ({ data: { entries: { entry: { id: 'entry' } } } }),
}));
vi.mock('../../../../common/components/modal/Modal', () => ({ default: () => createElement('div', { id: 'modal' }) }));
vi.mock('../../../../features/rundown/entry-editor/EntryEditor', () => ({ default: () => null }));

describe('EntryEditModal', () => {
  let root: Root;
  let container: HTMLDivElement;

  const render = (...scopes: Scope[]) =>
    act(() =>
      root.render(
        scopes.map((scope) =>
          createElement(
            TestScope.context.Provider,
            { key: scope.scopeId, value: scope },
            createElement(EntryEditModal),
          ),
        ),
      ),
    );

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    TestScope.context = createContext<Scope>({ rundownId: '', scopeId: '' });
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    useEditModal.getState().clearSelection();
    vi.unstubAllGlobals();
  });

  it('closes when the scope moves to another rundown, rather than editing it', () => {
    useEditModal.getState().setEditableEntry('entry', 'rundown-a', 'left');
    render({ rundownId: 'rundown-a', scopeId: 'left' });
    expect(container.querySelector('#modal')).not.toBeNull();

    render({ rundownId: 'rundown-b', scopeId: 'left' });

    expect(container.querySelector('#modal')).toBeNull();
    expect(useEditModal.getState().selectedEntryId).toBeNull();
  });

  it('opens once when two scopes show the same rundown', () => {
    useEditModal.getState().setEditableEntry('entry', 'rundown-a', 'right');
    render({ rundownId: 'rundown-a', scopeId: 'left' }, { rundownId: 'rundown-a', scopeId: 'right' });

    expect(container.querySelectorAll('#modal')).toHaveLength(1);
    expect(useEditModal.getState().selectedEntryId).toBe('entry');
  });
});
