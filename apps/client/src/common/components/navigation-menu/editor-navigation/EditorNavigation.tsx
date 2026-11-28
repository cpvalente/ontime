import { IoLockClosedOutline } from 'react-icons/io5';
import { matchPath, useLocation, useNavigate } from 'react-router';

import { useIsSmallDevice } from '../../../hooks/useIsSmallDevice';
import NavigationMenuItem from '../navigation-menu-item/NavigationMenuItem';

export default function EditorNavigation() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isCurrent = (path: string) => matchPath(path, pathname) !== null;
  const isSmallDevice = useIsSmallDevice();

  if (!isSmallDevice) {
    return (
      <NavigationMenuItem active={isCurrent('/editor')} onClick={() => navigate('/editor')}>
        <IoLockClosedOutline />
        Editor
      </NavigationMenuItem>
    );
  }

  return (
    <>
      <NavigationMenuItem active={isCurrent('/timercontrol')} onClick={() => navigate('/timercontrol')}>
        <IoLockClosedOutline />
        Timer Controls
      </NavigationMenuItem>

      <NavigationMenuItem active={isCurrent('/messagecontrol')} onClick={() => navigate('/messagecontrol')}>
        <IoLockClosedOutline />
        Message Controls
      </NavigationMenuItem>

      <NavigationMenuItem active={isCurrent('/rundown')} onClick={() => navigate('/rundown')}>
        <IoLockClosedOutline />
        Rundown
      </NavigationMenuItem>
    </>
  );
}
