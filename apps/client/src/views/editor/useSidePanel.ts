import { useLocalStorage } from '@mantine/hooks';

import { useEditorFollowMode } from '../../features/rundown/useEditorFollowMode';

/** Whether the right side of the editor is open, remembered for each mode */
export function useSidePanel() {
  const { editorMode } = useEditorFollowMode();
  const [isOpen, setIsOpen] = useLocalStorage({
    key: `editor-side-${editorMode}`,
    defaultValue: true,
    getInitialValueInEffect: false,
  });

  return { isOpen, toggle: () => setIsOpen((current) => !current) };
}
