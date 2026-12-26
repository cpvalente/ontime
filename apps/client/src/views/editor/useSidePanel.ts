import { useLocalStorage } from '@mantine/hooks';
import { useCallback } from 'react';

import { useEditorFollowMode } from '../../features/rundown/useEditorFollowMode';
import { AppMode } from '../../ontimeConfig';

/** Whether the right side of the editor is open, remembered for each mode */
export function useSidePanel(mode?: AppMode) {
  const { editorMode } = useEditorFollowMode();
  const [isOpen, setIsOpen] = useLocalStorage({
    key: `editor-side-${mode ?? editorMode}`,
    defaultValue: true,
    getInitialValueInEffect: false,
  });

  const open = useCallback(() => setIsOpen(true), [setIsOpen]);

  return { isOpen, open, toggle: () => setIsOpen((current) => !current) };
}
