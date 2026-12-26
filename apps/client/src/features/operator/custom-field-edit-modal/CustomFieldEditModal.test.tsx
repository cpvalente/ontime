import { act } from 'react';
import { createRoot } from 'react-dom/client';

import * as entryActionsContext from '../../../common/context/EntryActionsContext';
import * as customFieldsQuery from '../../../common/hooks-query/useCustomFields';
import type { EditEvent } from '../operator.types';
import CustomFieldEditModal from './CustomFieldEditModal';

const field = { key: 'audio', type: 'text', label: 'Audio', colour: '' } as const;
const event: EditEvent = {
  id: 'a',
  cue: 'A2',
  title: 'Mira Vale',
  subscriptions: [{ id: 'audio', label: 'Audio', colour: '', value: 'Lapel', field }],
};

async function saveWith(isSaved: boolean) {
  const onClose = vi.fn();
  const updateEntry = vi.fn().mockResolvedValue(isSaved);
  vi.spyOn(entryActionsContext, 'useEntryActionsContext').mockReturnValue({ updateEntry } as never);
  vi.spyOn(customFieldsQuery, 'default').mockReturnValue({ fieldsByKey: new Map() } as never);

  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<CustomFieldEditModal event={event} onClose={onClose} />));

  const textarea = document.querySelector('textarea')!;
  textarea.value = 'Headset';
  const save = [...document.querySelectorAll('button')].find((button) => button.textContent === 'Save')!;
  await act(async () => save.click());

  const text = document.querySelector('textarea')?.value;
  await act(async () => root.unmount());
  return { onClose, updateEntry, text };
}

describe('CustomFieldEditModal', () => {
  beforeEach(() => vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true));
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('closes once the changes are saved', async () => {
    const { onClose, updateEntry } = await saveWith(true);
    expect(updateEntry).toHaveBeenCalledExactlyOnceWith({ id: 'a', custom: { audio: 'Headset' } });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('stays open with the text when the changes could not be saved', async () => {
    const { onClose, text } = await saveWith(false);
    expect(onClose).not.toHaveBeenCalled();
    expect(text).toBe('Headset');
  });
});
