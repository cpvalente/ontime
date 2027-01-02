import { IoLockClosedOutline } from 'react-icons/io5';
import { matchPath, useLocation, useNavigate } from 'react-router';

import { panelComponents, viewComponents } from '../../../../views/viewComponents';
import { useIsSmallDevice } from '../../../hooks/useIsSmallDevice';
import NavigationMenuItem from '../navigation-menu-item/NavigationMenuItem';

const editorItems = [{ path: '/editor', label: 'Editor', component: viewComponents.editor }];

/** the editor does not fit a small device, which gets its panels instead */
const panelItems = [
  { path: '/timercontrol', label: 'Timer controls', component: panelComponents.timercontrol },
  { path: '/messagecontrol', label: 'Message controls', component: panelComponents.messagecontrol },
  { path: '/rundown', label: 'Rundown', component: panelComponents.rundown },
];

export default function EditorNavigation() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isSmallDevice = useIsSmallDevice();

  return (isSmallDevice ? panelItems : editorItems).map(({ path, label, component }) => (
    <NavigationMenuItem
      key={path}
      active={matchPath(path, pathname) !== null}
      onClick={() => navigate(path)}
      onPrepare={component.preload}
    >
      <IoLockClosedOutline />
      {label}
    </NavigationMenuItem>
  ));
}
