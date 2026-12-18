import { useDisclosure, useHotkeys } from '@mantine/hooks';

import Finder from '../../../views/editor/finder/Finder';
import useAppSettingsNavigation from '../../app-settings/useAppSettingsNavigation';

// not memoised: in the production build a memo component kept the hotkeys of its first render,
// so the shortcut did not stand down while the settings are open
export default FinderPlacement;

function FinderPlacement() {
  const [isOpen, handler] = useDisclosure();
  const { isOpen: isSettingsOpen } = useAppSettingsNavigation();

  /**
   * The empty tagsToIgnore is significant: by default the hook skips input elements,
   * which would make the shortcut dead while editing an entry.
   *
   * This opens rather than toggles. Toggling on a key that also mounts and unmounts the
   * dialog races against it, and browsers treat a repeated find shortcut as "focus the
   * search again" rather than "close it". The finder selects its input instead, and
   * Escape closes.
   *
   * The settings open over the editor, the finder stays closed behind them.
   * The finder renders outside the hidden editor, so it is kept off screen while the settings are open
   */
  useHotkeys(isSettingsOpen ? [] : [['mod + f', handler.open, { preventDefault: true }]], []);

  if (isOpen && !isSettingsOpen) {
    return <Finder isOpen={isOpen} onClose={handler.close} />;
  }

  return null;
}
